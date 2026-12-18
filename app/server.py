"""FastAPI app: REST for profile/coins, a WebSocket for live rooms, static mini app, and the bot (polling).

Run with ONE worker (rooms live in memory):  uvicorn app.server:app --host 0.0.0.0 --port 8000
"""
from __future__ import annotations

import asyncio
import contextlib
import html
import json
import logging
import os
import time

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .auth import AuthError, user_from_init_data
from .config import load_settings
from .db import DB
from . import broadcast as bcast
from .arcade import Arcade
from .idle import Idle
from .games import GAME_INFO, GAMES, LISTED
from .howto import ARCADE_TIPS, HOWTO
from .games.base import GameError
from .rooms import RoomManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("server")

settings = load_settings()
db = DB(settings.db_path, settings.starting_coins, settings.daily_bonus)
rooms = RoomManager(db, settings)
arcade = Arcade(db)
from .progress import Progress  # noqa: E402
progress = Progress(db)
db.on_match = progress.on_match
idle = Idle(arcade)
WEB_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "webapp")
BETS = [0, 50, 100, 500, 1000]


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.bot_username = ""
    app.state.bot = None
    app.state.arc_titles = {}
    app.state.seen = {}      # uid -> (last api call ts, name, photo): who is online right now
    app.state.challenged = {}
    app.state.playing = {}   # (group id, uid) -> (status message id, started ts)
    tasks = [asyncio.create_task(rooms.janitor()), asyncio.create_task(rooms.host_watch())]
    mongo = None
    if settings.mongo_uri:
        try:
            from .mongo_sync import MongoSync, connect

            mongo = MongoSync(db, await asyncio.to_thread(connect, settings.mongo_uri, settings.mongo_db))
            await asyncio.to_thread(mongo.restore)
            await asyncio.to_thread(mongo.flush)
            tasks.append(asyncio.create_task(mongo.run()))
            log.info("MongoDB sync on (database %s)", settings.mongo_db)
        except Exception:
            log.exception("MongoDB unavailable, continuing with SQLite only (check MONGO_URI)")
            mongo = None
    bot = None
    if settings.bot_token:
        try:
            from .bot import ARCADE, build, prepare

            app.state.arc_titles = {k: (e, t) for k, e, t in ARCADE}

            bot, dp, ctx = build(settings, db, rooms)
            await prepare(bot, settings, ctx)
            app.state.bot_username = ctx["username"]
            app.state.ctx = ctx
            app.state.bot = bot
            tasks.append(
                asyncio.create_task(
                    dp.start_polling(bot, handle_signals=False, allowed_updates=dp.resolve_used_update_types())
                )
            )
            log.info("Bot @%s started", ctx["username"])
        except Exception:
            log.exception("Bot failed to start (check BOT_TOKEN). The web server keeps running.")
    else:
        log.warning("BOT_TOKEN is empty: running web server only")
    if settings.dev_mode:
        log.warning("DEV_MODE is ON: anyone can log in as any user. Never use this in production.")
    yield
    for t in tasks:
        t.cancel()
    if mongo:
        with contextlib.suppress(Exception):
            await asyncio.to_thread(mongo.flush)
    if bot:
        with contextlib.suppress(Exception):
            await bot.session.close()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def no_cache(request: Request, call_next):
    resp = await call_next(request)
    if not request.url.path.startswith("/api"):
        resp.headers["Cache-Control"] = "no-cache"
    return resp


SEEN: dict = {}        # uid -> (last api call ts, name, photo): who is online right now
CHALLENGE_TS: dict = {}
ONLINE_WINDOW = 120


def public_user(u: dict) -> dict:
    return {k: u[k] for k in ("id", "name", "username", "photo", "coins", "games", "wins")}


def auth_user(request: Request) -> dict:
    try:
        tg = user_from_init_data(request.headers.get("x-init-data", ""), settings)
    except AuthError as e:
        raise HTTPException(status_code=401, detail=str(e))
    u = db.upsert_user(tg["id"], tg["name"], tg["username"], tg["photo"])
    if u.get("banned"):
        raise HTTPException(status_code=403, detail="Your account is banned")
    SEEN[u["id"]] = (time.time(), u["name"], u.get("photo"))   # presence for the Live list
    return u


@app.get("/healthz")
async def healthz():
    return {"ok": True, "rooms": len(rooms.rooms)}


@app.get("/api/config")
async def config():
    return {
        "bot": app.state.bot_username,
        "app": (getattr(app.state, "ctx", None) or {}).get("app_short", "") if (getattr(app.state, "ctx", None) or {}).get("app_ok") else "",
        "games": {k: ({**v, "hidden": True} if k not in LISTED else v) for k, v in GAME_INFO.items()},
        "bets": BETS,
        "daily": settings.daily_bonus,
        "rake": settings.rake_percent,
        "dev": settings.dev_mode,
        "owner": {"name": settings.owner_name, "username": settings.owner_username},
        "sister": settings.sister_bot,
        "community": settings.community,
        "howto": HOWTO,
        "arcade_tips": ARCADE_TIPS,
        "version": "2.1",
    }


@app.post("/api/me")
async def me(request: Request):
    u = auth_user(request)
    return {"user": public_user(u), "daily_wait": db.daily_wait(u["id"]), "is_admin": u["id"] in settings.admin_ids}


@app.post("/api/daily")
async def daily(request: Request):
    u = auth_user(request)
    ok, coins, wait = db.claim_daily(u["id"])
    return {"claimed": ok, "coins": coins, "wait": wait, "bonus": getattr(db, "last_bonus", settings.daily_bonus) if ok else settings.daily_bonus}


@app.get("/api/leaderboard")
async def leaderboard():
    return {"rows": [{k: r[k] for k in ("id", "name", "username", "photo", "wins", "games")} for r in db.leaderboard(15)]}


@app.post("/api/room")
async def create_room(request: Request):
    u = auth_user(request)
    try:
        data = await request.json()
        game, bet = data.get("game"), data.get("bet", 0)
    except Exception:
        raise HTTPException(400, "Bad request")
    try:
        room = rooms.create(u["id"], game, bet)
    except GameError as e:
        raise HTTPException(400, str(e))
    return {"code": room.code}


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    room, uid = None, None
    window = []  # recent message timestamps for a basic flood guard
    try:
        while True:
            raw = await ws.receive_text()
            now = time.monotonic()
            window = [x for x in window if now - x < 5] + [now]
            if len(window) > 120:
                await ws.send_json({"t": "error", "fatal": True, "msg": "Too many requests"})
                break
            if len(raw) > 2000:
                continue
            try:
                msg = json.loads(raw)
                if not isinstance(msg, dict):
                    raise ValueError
            except ValueError:
                await ws.send_json({"t": "error", "msg": "Bad message"})
                continue
            t = msg.get("t")
            if t == "ping":
                await ws.send_json({"t": "pong"})
                continue
            try:
                if room is None:
                    if t != "join":
                        continue
                    try:
                        tg = user_from_init_data(str(msg.get("initData", "")), settings)
                    except AuthError as e:
                        await ws.send_json({"t": "error", "fatal": True, "msg": str(e)})
                        break
                    r = rooms.get(str(msg.get("room", "")))
                    if r is None:
                        await ws.send_json({"t": "error", "fatal": True, "msg": "Room not found or expired"})
                        break
                    user = db.upsert_user(tg["id"], tg["name"], tg["username"], tg["photo"])
                    if user.get("banned"):
                        await ws.send_json({"t": "error", "fatal": True, "msg": "Your account is banned"})
                        break
                    await rooms.join(r, user, ws)
                    room, uid = r, user["id"]
                    for entry in r.chat[-15:]:
                        await ws.send_json(entry)
                else:
                    await rooms.handle(room, uid, msg)
            except GameError as e:
                fatal = room is None
                await ws.send_json({"t": "error", "msg": str(e), "fatal": fatal})
                if fatal:
                    break
    except WebSocketDisconnect:
        pass
    except Exception:
        log.exception("websocket crashed")
    finally:
        if room is not None:
            await rooms.disconnect(room, uid, ws)
        with contextlib.suppress(Exception):
            await ws.close()


async def body(request: Request) -> dict:
    try:
        d = await request.json()
    except Exception:
        raise HTTPException(400, "Bad request")
    if not isinstance(d, dict):
        raise HTTPException(400, "Bad request")
    return d


def arc_call(fn, *a):
    try:
        return fn(*a)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.post("/api/missions")
async def missions(request: Request):
    u = auth_user(request)
    return progress.state(u["id"])


@app.post("/api/missions/claim")
async def missions_claim(request: Request):
    u, d = auth_user(request), await body(request)
    res = arc_call(progress.claim, u["id"], d.get("id"))
    return {**res, **progress.state(u["id"])}


@app.post("/api/arcade/start")
async def arcade_start(request: Request):
    u, d = auth_user(request), await body(request)
    arc_call(arcade.start, u["id"], d.get("game"))
    gid = d.get("gid")
    if isinstance(gid, int) and not isinstance(gid, bool) and gid < 0 and app.state.bot is not None:
        asyncio.create_task(announce_playing(gid, u, d.get("game")))
    return {"ok": True, "left": arcade.left_today(u["id"])}


async def announce_playing(gid: int, u: dict, game):
    """Group status line: 'X is playing <game>' (edited into 'X scored N' on claim). The Bot API has no
    'playing a game' chat action, so a live status message is the closest visible signal."""
    try:
        bot = app.state.bot
        mem = await asyncio.wait_for(bot.get_chat_member(gid, u["id"]), 4)
        if mem.status in ("left", "kicked"):
            return
        e, t = app.state.arc_titles.get(game, ("🎮", str(game)))
        key, now = (gid, u["id"]), time.time()
        old = app.state.playing.get(key)
        txt = f"{e} <b>{html.escape(u['name'])}</b> is playing <b>{html.escape(t)}</b>…"
        if old and now - old[1] < 600:
            with contextlib.suppress(Exception):
                await bot.edit_message_text(txt, chat_id=gid, message_id=old[0])
            app.state.playing[key] = (old[0], now, game)
            return
        m = await asyncio.wait_for(bot.send_message(gid, txt + "\n<i>Join in: /arcade</i>", disable_notification=True), 6)
        app.state.playing[key] = (m.message_id, now, game)
    except Exception:
        log.debug("announce_playing failed", exc_info=True)


async def announce_score(gid: int, u: dict, game, score: int):
    try:
        old = app.state.playing.get((gid, u["id"]))
        if not old:
            return
        e, t = app.state.arc_titles.get(game, ("🎮", str(game)))
        await app.state.bot.edit_message_text(
            f"{e} <b>{html.escape(u['name'])}</b> scored <b>{score}</b> in <b>{html.escape(t)}</b> 🏁\n<i>Beat it: /arcade · ranking: /arcadetop</i>",
            chat_id=gid, message_id=old[0])
    except Exception:
        log.debug("announce_score failed", exc_info=True)


@app.post("/api/arcade/claim")
async def arcade_claim(request: Request):
    u, d = auth_user(request), await body(request)
    res = arc_call(arcade.claim, u["id"], d.get("game"), d.get("score"))
    try:
        res["progress"] = progress.on_arcade(u["id"], d.get("game"), res["score"])
    except Exception:
        log.debug("progress failed", exc_info=True)
    gid = d.get("gid")
    if isinstance(gid, int) and not isinstance(gid, bool) and gid < 0:       # played from a group: count it on that group's board
        try:
            bot = app.state.bot
            if bot is not None:
                mem = await asyncio.wait_for(bot.get_chat_member(gid, u["id"]), 4)
                if mem.status not in ("left", "kicked"):
                    db.arc_group_score(gid, u["id"], d.get("game"), res["score"])
                    res["group"] = True
                    asyncio.create_task(announce_score(gid, u, d.get("game"), res["score"]))
        except Exception:
            pass
    return res


@app.post("/api/tap")
async def tap(request: Request):
    u, d = auth_user(request), await body(request)
    if d.get("n") is None:
        return arcade.tap_state(u["id"])
    return arc_call(arcade.tap, u["id"], d.get("n"))


@app.post("/api/tap/upgrade")
async def tap_upgrade(request: Request):
    u = auth_user(request)
    return arc_call(arcade.tap_upgrade, u["id"])


@app.post("/api/farm")
async def farm(request: Request):
    u, d = auth_user(request), await body(request)
    if not d.get("action"):
        return arcade.farm_state(u["id"])
    return arc_call(arcade.farm_act, u["id"], d.get("idx"), d.get("action"))


@app.post("/api/idle/{kind}")
async def idle_api(kind: str, request: Request):
    u, d = auth_user(request), await body(request)
    if not d.get("action"):
        return arc_call(idle.state, kind, u["id"])
    return arc_call(idle.act, kind, u["id"], d.get("action"), d.get("arg"))


def owner_user(request: Request) -> dict:
    u = auth_user(request)
    if u["id"] not in settings.admin_ids:
        raise HTTPException(403, "Owner only")
    return u


def room_activity(uid: int):
    for r in rooms.rooms.values():
        if r.conns.get(uid):
            info = GAME_INFO.get(r.game_type, {})
            return {"room": r.code, "game": r.game_type, "title": info.get("title", r.game_type), "emoji": info.get("emoji", "🎮"), "status": r.status}
    return None


@app.post("/api/live")
async def live(request: Request):
    """Who is online and which matches can be watched. Names/photos only - ids are shown to the owner."""
    u = auth_user(request)
    now = time.time()
    is_owner = u["id"] in settings.admin_ids
    online = []
    for uid, (ts, name, photo) in list(SEEN.items()):
        act = room_activity(uid)
        if now - ts > ONLINE_WINDOW and not act:
            if now - ts > 3600:
                SEEN.pop(uid, None)
            continue
        if uid == u["id"]:
            continue
        row = {"name": name, "photo": photo, "act": act, "uid": uid}
        online.append(row)
    for r in rooms.rooms.values():     # players connected in a room but not seen via the REST api
        for p in r.players:
            if r.conns.get(p.uid) and not p.is_bot and p.uid not in SEEN and p.uid != u["id"]:
                online.append({"name": p.name, "photo": p.photo, "act": room_activity(p.uid), "uid": p.uid})
    online.sort(key=lambda x: (x["act"] is None, x["name"].lower()))
    matches = []
    for r in rooms.rooms.values():
        if r.status not in ("playing", "lobby") or not r.players:
            continue
        info = GAME_INFO.get(r.game_type, {})
        humans = [p for p in r.players if not p.is_bot]
        if not humans or not any(r.conns.get(p.uid) for p in humans):
            continue
        matches.append({"code": r.code, "game": r.game_type, "title": info.get("title", r.game_type), "emoji": info.get("emoji", "🎮"),
                        "status": r.status, "players": [p.name for p in r.players][:6], "max": r.max_players, "bet": r.bet,
                        "watching": sum(1 for w in r.watchers if r.conns.get(w))})
    matches.sort(key=lambda m: (m["status"] != "playing", -m["watching"]))
    for row in online:
        row["challengeable"] = True
    return {"online": online[:80], "online_total": len(online), "matches": matches[:40], "you_online": 1 + len(online)}


@app.post("/api/challenge")
async def challenge(request: Request):
    """Create a room and DM the other player an invite button. Body: {uid, game}"""
    u = auth_user(request)
    d = await body(request)
    try:
        tid = int(d.get("uid"))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Pick a player")
    game = d.get("game")
    if game not in GAME_INFO or tid == u["id"]:
        raise HTTPException(status_code=400, detail="Pick a game and another player")
    now = time.time()
    if now - CHALLENGE_TS.get(u["id"], 0) < 20:
        raise HTTPException(status_code=429, detail="Wait a few seconds between challenges")
    CHALLENGE_TS[u["id"]] = now
    t = db.get_user(tid)
    if t is None or t.get("banned"):
        raise HTTPException(status_code=404, detail="Player not found")
    try:
        room = rooms.create(u["id"], game, 0)
    except GameError as e:
        raise HTTPException(status_code=400, detail=str(e))
    info = GAME_INFO[game]
    dm = False
    bot = app.state.bot
    if bot is not None and t.get("dm_ok", 1):
        try:
            from aiogram.types import InlineKeyboardButton as B, InlineKeyboardMarkup as M, WebAppInfo
            await bot.send_message(tid, f"⚔️ <b>{html.escape(u['name'])}</b> challenges you to <b>{info['emoji']} {html.escape(info['title'])}</b>!",
                                   reply_markup=M(inline_keyboard=[[B(text="▶️ Accept", web_app=WebAppInfo(url=f"{settings.webapp_url}?room={room.code}"))]]))
            dm = True
        except Exception:
            log.info("challenge DM to %s failed", tid)
    return {"code": room.code, "dm": dm}


@app.post("/api/owner/stats")
async def owner_stats(request: Request):
    owner_user(request)
    st = db.stats()
    st["live_rooms"] = len(rooms.rooms)
    st["online"] = sum(len(r.conns) for r in rooms.rooms.values())
    st["online_now"] = sum(1 for ts, _, _ in SEEN.values() if time.time() - ts < ONLINE_WINDOW)
    return st


@app.post("/api/owner/user")
async def owner_user_action(request: Request):
    owner_user(request)
    d = await body(request)
    uid, act = d.get("uid"), d.get("action")
    if isinstance(uid, bool) or not isinstance(uid, int) or uid in settings.admin_ids and act == "ban":
        raise HTTPException(400, "Bad user id")
    if db.get_user(uid) is None:
        raise HTTPException(404, "Unknown user id")
    if act in ("ban", "unban"):
        db.set_ban(uid, act == "ban")
    elif act == "coins":
        amt = d.get("amount")
        if isinstance(amt, bool) or not isinstance(amt, int) or abs(amt) > 10**7 or db.add_coins(uid, amt, "owner") is None:
            raise HTTPException(400, "Bad amount")
    elif act != "info":
        raise HTTPException(400, "Bad action")
    u = db.get_user(uid)
    return {"id": uid, "name": u["name"], "username": u["username"], "coins": u["coins"], "games": u["games"], "wins": u["wins"], "banned": bool(u["banned"])}


@app.post("/api/owner/broadcast")
async def owner_broadcast(request: Request):
    owner_user(request)
    d = await body(request)
    text, kind = d.get("text"), d.get("target", "users")
    if not isinstance(text, str) or not text.strip() or len(text) > 3500 or kind not in ("users", "groups", "all"):
        raise HTTPException(400, "Bad broadcast")
    bot = app.state.bot
    if bot is None:
        raise HTTPException(503, "Bot is not running")
    targets = (db.user_ids() if kind in ("users", "all") else []) + (db.chat_ids() if kind in ("groups", "all") else [])

    async def send(t):
        try:
            await bot.send_message(t, text)
            return "ok"
        except Exception as e:  # classify by name so we don't import aiogram here
            n = type(e).__name__
            if n == "TelegramRetryAfter":
                return ("retry", getattr(e, "retry_after", 3))
            if n == "TelegramForbiddenError":
                return "blocked"
            if n == "TelegramBadRequest":
                s = str(e).lower()
                return "gone" if any(x in s for x in ("chat not found", "user not found", "deactivated", "kicked", "not a member")) else "fail"
            return "fail"

    async def job():
        res = await bcast.run(targets, send, 0.05)
        for t in res["blocked_ids"] + res["gone_ids"]:
            db.mark_dm(t, False) if t > 0 else db.set_chat_active(t, False)
        log.info("broadcast finished: %s", {k: v for k, v in res.items() if not k.endswith("_ids")})

    asyncio.create_task(job())
    return {"queued": len(targets)}


# Mounted last so the API routes above win.
app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
