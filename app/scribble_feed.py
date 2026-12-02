"""Mirrors a Scribble game that was started from a group into that group chat: one photo per turn showing the live
drawing (rendered from the strokes with PIL), edited in place as the artist draws, then captioned with the answer."""
from __future__ import annotations

import asyncio
import contextlib
import html
import io
import logging
import time

from PIL import Image, ImageDraw

log = logging.getLogger("scribble_feed")
W, H = 640, 480
EDIT_EVERY = 4.0


def render(strokes, title: str = "") -> bytes:
    im = Image.new("RGB", (W, H), "#ffffff")
    d = ImageDraw.Draw(im)
    for y in range(0, H, 40):
        d.line([(0, y), (W, y)], fill="#f1f3f8")
    for x in range(0, W, 40):
        d.line([(x, 0), (x, H)], fill="#f1f3f8")
    for s in strokes or []:
        pts = [(p[0] * W, p[1] * H) for p in s.get("p", [])]
        col, w = s.get("c", "#111111"), int(s.get("w", 4)) * 2
        if len(pts) == 1:
            x, y = pts[0]; d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=col)
        elif len(pts) > 1:
            d.line(pts, fill=col, width=w, joint="curve")
            for x, y in (pts[0], pts[-1]):
                d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=col)
    d.rectangle([0, 0, W - 1, H - 1], outline="#cfd6e4", width=3)
    out = io.BytesIO()
    im.save(out, "PNG", optimize=True)
    return out.getvalue()


def _name(room, uid):
    p = room.player(uid)
    return html.escape(p.name if p else str(uid))


def caption(room, g, reveal=None) -> str:
    board = " · ".join(f"{_name(room, u)} <b>{g.score[u]}</b>" for u in sorted(g.players, key=lambda x: -g.score[x])[:6])
    if g.finished:
        win = f"🏆 Winner: <b>{_name(room, g.winner)}</b>" if g.winner is not None else "🤝 It's a draw!"
        return f"🎨 <b>Scribble — game over</b>\n{win}\n{board}"
    head = f"🎨 <b>Scribble</b> · turn {min(g.turn_no + 1, len(g.order))}/{len(g.order)}\n✏️ Artist: <b>{_name(room, g.drawer)}</b>"
    if reveal:
        return head + f"\n✅ The word was <b>{html.escape(reveal)}</b> · {len(g.guessed)} guessed\n{board}"
    hint = " ".join("_" for _ in g.word)
    return head + f"\n🔤 <code>{hint}</code> ({len(g.word)} letters) · ✅ {len(g.guessed)}/{max(1, len(g.players) - 1)} guessed\n{board}\n<i>Join the room to guess!</i>"


async def run(bot, room, chat_id: int, kb=None):
    """Background task: lives as long as the room does."""
    from aiogram.types import BufferedInputFile, InputMediaPhoto
    msg_id, turn_seen, sig, last_edit, last_g = None, -1, None, 0.0, None
    started = time.time()
    try:
        while True:
            await asyncio.sleep(1.5)
            g = room.game
            if room.status == "lobby" or g is None or getattr(g, "name", "") != "scribble":
                if time.time() - started > 1800 or room.status == "finished":
                    return
                continue
            turn = g.turn_no
            if g.finished:      # the last picture is already in the group: just put the final result under it
                lt = g.last_turn or {}
                if msg_id is not None:
                    with contextlib.suppress(Exception):
                        await bot.edit_message_caption(chat_id=chat_id, message_id=msg_id, caption=caption(room, g) + (f"\n✅ Last word: <b>{html.escape(lt.get('word', ''))}</b>" if lt.get("word") else ""))
                else:
                    with contextlib.suppress(Exception):
                        await bot.send_message(chat_id, caption(room, g))
                return
            # a turn ended: reveal the answer on the old picture, then start a fresh message
            if turn != turn_seen and msg_id is not None and last_g is not None and not g.finished:
                lt = g.last_turn or {}
                with contextlib.suppress(Exception):
                    await bot.edit_message_caption(chat_id=chat_id, message_id=msg_id, caption=caption(room, g, reveal=lt.get("word")))
                msg_id = None
            now = time.time()
            s = (turn, g.seq, g.npoints, len(g.guessed), g.finished)
            if s == sig or (msg_id is not None and now - last_edit < EDIT_EVERY and not g.finished):
                if g.finished and msg_id is not None and s == sig:
                    return
                continue
            png = await asyncio.to_thread(render, g.strokes)
            cap = caption(room, g)
            try:
                if msg_id is None:
                    m = await bot.send_photo(chat_id, BufferedInputFile(png, "scribble.png"), caption=cap, reply_markup=kb)
                    msg_id = m.message_id
                else:
                    await bot.edit_message_media(chat_id=chat_id, message_id=msg_id, media=InputMediaPhoto(media=BufferedInputFile(png, "scribble.png"), caption=cap, parse_mode="HTML"), reply_markup=kb)
            except Exception as e:
                if "not modified" not in str(e).lower():
                    log.debug("scribble feed edit failed: %s", e)
            sig, turn_seen, last_edit, last_g = s, turn, now, g
            if g.finished:
                return
    except asyncio.CancelledError:
        raise
    except Exception:
        log.exception("scribble feed crashed")
