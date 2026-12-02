"""Player progression: XP / level, 3 daily missions with coin+XP rewards, and a weekly XP ranking.
Everything is derived from server-validated events (arcade claims and finished matches)."""
from __future__ import annotations

import hashlib
import math
import time

# (id, title template, kind, goal, coins, xp)
POOL = [
    ("arc3", "Play {n} arcade games", "arc_plays", 3, 60, 40),
    ("arc6", "Play {n} arcade games", "arc_plays", 6, 120, 70),
    ("arcd3", "Play {n} different arcade games", "arc_distinct", 3, 90, 60),
    ("arcd5", "Play {n} different arcade games", "arc_distinct", 5, 160, 90),
    ("sc100", "Score {n}+ in one arcade run", "arc_score", 100, 80, 50),
    ("sc300", "Score {n}+ in one arcade run", "arc_score", 300, 140, 80),
    ("mp2", "Finish {n} multiplayer matches", "mp_plays", 2, 80, 50),
    ("mp4", "Finish {n} multiplayer matches", "mp_plays", 4, 150, 80),
    ("win1", "Win {n} multiplayer match", "mp_wins", 1, 120, 70),
    ("win2", "Win {n} multiplayer matches", "mp_wins", 2, 220, 110),
]
BY_ID = {m[0]: m for m in POOL}
KINDS_PER_DAY = ("arc_plays", "arc_distinct", "arc_score", "mp_plays", "mp_wins")


def level_of(xp: int) -> int:
    return int(math.sqrt(max(0, xp) / 100)) + 1


def level_floor(level: int) -> int:
    return 100 * (level - 1) ** 2


RANKS = ["Rookie", "Player", "Pro", "Elite", "Master", "Legend"]


def rank_of(level: int) -> str:
    return RANKS[min(len(RANKS) - 1, (level - 1) // 4)]


class Progress:
    def __init__(self, db, clock=time.time):
        self.db, self.clock = db, clock
        db.c.executescript(
            "CREATE TABLE IF NOT EXISTS mission_prog(uid INTEGER NOT NULL, day TEXT NOT NULL, mid TEXT NOT NULL,"
            " prog INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, seen TEXT NOT NULL DEFAULT '',"
            " PRIMARY KEY(uid, day, mid));"
            "CREATE TABLE IF NOT EXISTS xp_week(uid INTEGER NOT NULL, week TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0,"
            " PRIMARY KEY(uid, week));"
        )

    def _day(self):
        return time.strftime("%Y-%m-%d", time.gmtime(self.clock()))

    def _week(self):
        t = time.gmtime(self.clock())
        return time.strftime("%G-W%V", t)

    def today_ids(self, uid: int):
        """3 missions per day: one each from 3 different kinds, deterministic per (uid, day)."""
        h = int(hashlib.sha256(f"{uid}:{self._day()}".encode()).hexdigest(), 16)
        kinds = list(KINDS_PER_DAY)
        picks = []
        for i in range(3):
            k = kinds.pop(h % len(kinds))
            h //= 7
            opts = [m for m in POOL if m[2] == k]
            picks.append(opts[h % len(opts)][0])
            h //= 5
        return picks

    # ---- xp
    def add_xp(self, uid: int, n: int) -> dict:
        n = int(n)
        if n <= 0 or uid <= 0:
            return {}
        before = level_of(self.db.get_user(uid)["xp"])
        self.db.c.execute("UPDATE users SET xp = xp + ? WHERE id=?", (n, uid))
        self.db.c.execute(
            "INSERT INTO xp_week(uid,week,xp) VALUES(?,?,?) ON CONFLICT(uid,week) DO UPDATE SET xp = xp + excluded.xp",
            (uid, self._week(), n))
        after = level_of(self.db.get_user(uid)["xp"])
        return {"xp": n, "level_up": after > before, "level": after}

    # ---- events
    def _bump(self, uid, kind, amount=1, value=None, key=""):
        day = self._day()
        for mid in self.today_ids(uid):
            m = BY_ID[mid]
            if m[2] != kind:
                continue
            self.db.c.execute("INSERT OR IGNORE INTO mission_prog(uid,day,mid) VALUES(?,?,?)", (uid, day, mid))
            row = self.db.c.execute("SELECT prog,seen FROM mission_prog WHERE uid=? AND day=? AND mid=?", (uid, day, mid)).fetchone()
            prog, seen = row["prog"], row["seen"]
            if kind == "arc_distinct":
                s = set(filter(None, seen.split(",")))
                s.add(key)
                prog, seen = len(s), ",".join(sorted(s))
            elif kind == "arc_score":
                prog = max(prog, int(value or 0))
            else:
                prog += amount
            self.db.c.execute("UPDATE mission_prog SET prog=?, seen=? WHERE uid=? AND day=? AND mid=?", (prog, seen, uid, day, mid))

    def on_arcade(self, uid: int, game: str, score: int) -> dict:
        self._bump(uid, "arc_plays")
        self._bump(uid, "arc_distinct", key=game)
        self._bump(uid, "arc_score", value=score)
        return self.add_xp(uid, 6 + min(24, int(score) // 25))

    def on_match(self, uid: int, won: bool) -> dict:
        self._bump(uid, "mp_plays")
        if won:
            self._bump(uid, "mp_wins")
        return self.add_xp(uid, 20 + (30 if won else 0))

    # ---- views
    def state(self, uid: int) -> dict:
        u = self.db.get_user(uid)
        xp = u["xp"]
        lvl = level_of(xp)
        lo, hi = level_floor(lvl), level_floor(lvl + 1)
        day = self._day()
        rows = {r["mid"]: r for r in self.db.c.execute("SELECT mid,prog,claimed FROM mission_prog WHERE uid=? AND day=?", (uid, day))}
        ms = []
        for mid in self.today_ids(uid):
            _, title, kind, goal, coins, mxp = BY_ID[mid]
            r = rows.get(mid)
            prog = min(goal, r["prog"]) if r else 0
            ms.append({"id": mid, "title": title.format(n=goal), "goal": goal, "prog": prog, "coins": coins, "xp": mxp,
                       "done": prog >= goal, "claimed": bool(r and r["claimed"])})
        wk = self.db.c.execute(
            "SELECT x.uid AS id, u.name AS name, u.photo AS photo, x.xp AS xp FROM xp_week x JOIN users u ON u.id=x.uid "
            "WHERE x.week=? ORDER BY x.xp DESC, x.uid LIMIT 10", (self._week(),)).fetchall()
        return {"xp": xp, "level": lvl, "rank": rank_of(lvl), "into": xp - lo, "need": hi - lo, "missions": ms,
                "week": [dict(r) for r in wk]}

    def claim(self, uid: int, mid) -> dict:
        if mid not in self.today_ids(uid):
            raise ValueError("Not one of today's missions")
        _, title, kind, goal, coins, mxp = BY_ID[mid]
        day = self._day()
        r = self.db.c.execute("SELECT prog,claimed FROM mission_prog WHERE uid=? AND day=? AND mid=?", (uid, day, mid)).fetchone()
        if not r or r["prog"] < goal:
            raise ValueError("Mission not finished yet")
        cur = self.db.c.execute("UPDATE mission_prog SET claimed=1 WHERE uid=? AND day=? AND mid=? AND claimed=0", (uid, day, mid))
        if cur.rowcount != 1:
            raise ValueError("Already claimed")
        self.db.add_coins(uid, coins, f"mission:{mid}")
        up = self.add_xp(uid, mxp)
        return {"coins": coins, "xp": mxp, "level_up": bool(up.get("level_up")), "balance": self.db.get_user(uid)["coins"]}
