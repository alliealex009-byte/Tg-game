"""Arcade Showdown: 2-6 players each play the same solo arcade game at the same time; live scores are shared and the
highest final score wins. The server validates every score against the game's per-second cap, so a hacked client
cannot post an impossible number."""
from __future__ import annotations

import random
import time

from ..arcade import GAMES as ARC
from .base import BaseGame, GameError

TOTAL = 200.0          # seconds the room waits for everyone to finish
BOT_SECONDS = 55.0     # bots "finish" after about this long
# arcade game, typical score of an average human run (used for bot opponents)
BOT_AVG = {"runner3d": 380, "fruitslash": 55, "match3": 1800, "highway": 1700, "foxdash": 450, "skyhop": 300, "zigzag": 250, "archery": 450, "colorgate": 80}


class ShowdownGame(BaseGame):
    name = "showdown"
    arc = "runner3d"
    min_players = 2
    max_players = 6
    ticker = True
    phase_seconds = TOTAL
    phase_id = 0

    def __init__(self, players, rng=None, clock=time.monotonic):
        if not 2 <= len(players) <= 6:
            raise ValueError("Showdown needs 2-6 players")
        self.rng = rng or random.SystemRandom()
        self.clock = clock
        self.players = list(players)
        self.t0 = clock()
        self.start = {}                    # uid -> time the player pressed play
        self.live = {u: 0 for u in self.players}
        self.final = {}                    # uid -> final score
        avg = BOT_AVG[self.arc]
        self.bot_score = {u: int(avg * self.rng.uniform(0.45, 1.35)) for u in self.players if u < 0}
        self.bot_len = {u: BOT_SECONDS * self.rng.uniform(0.8, 1.3) for u in self.players if u < 0}
        self.winner, self.winners, self.finished, self.draw = None, None, False, False
        self.seq = 0

    def current(self):
        return None if self.finished else next((u for u in self.players if u > 0), self.players[0])

    def _cap(self, uid):
        mins, per_sec, _, _ = ARC[self.arc]
        el = self.clock() - self.start.get(uid, self.clock())
        return mins, per_sec * el + 5

    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The showdown is over")
        if uid not in self.players or uid < 0:
            raise GameError("You are not in this showdown")
        t = msg.get("t")
        if uid in self.final:
            raise GameError("You already finished your run")
        if t == "begin":
            self.start[uid] = self.clock()
            self.live[uid] = 0
            self.seq += 1
            return
        if t != "score":
            raise GameError("Unknown action")
        sc = msg.get("score")
        if isinstance(sc, bool) or not isinstance(sc, (int, float)) or sc != sc:
            raise GameError("Bad score")
        if uid not in self.start:
            raise GameError("Press play first")
        mins, cap = self._cap(uid)
        sc = int(max(0, min(sc, cap)))
        self.live[uid] = sc
        self.seq += 1
        if msg.get("final"):
            self.final[uid] = sc
            if all(u in self.final or u < 0 for u in self.players) and all(self._bot_done(u) for u in self.players if u < 0):
                self._finish()

    def _bot_done(self, u):
        return self.clock() - self.t0 >= self.bot_len[u]

    def _bot_now(self, u):
        f = min(1.0, (self.clock() - self.t0) / self.bot_len[u])
        return int(self.bot_score[u] * (f ** 0.8))

    def _scores(self):
        out = {}
        for u in self.players:
            if u < 0:
                out[u] = self._bot_now(u)
            else:
                out[u] = self.final.get(u, self.live.get(u, 0))
        return out

    def _finish(self):
        sc = self._scores()
        self.finished = True
        top = max(sc.values()) if sc else 0
        w = [u for u in self.players if sc[u] == top]
        if top > 0 and len(w) == 1:
            self.winner = w[0]
        else:
            self.draw = True

    def bot_due(self):
        if self.finished:
            return None
        if any(u < 0 and not self._bot_done(u) for u in self.players):
            return 1.0
        if all(u in self.final or u < 0 for u in self.players):
            return 0.2
        return None

    def bot_event(self):
        if all(u in self.final or u < 0 for u in self.players) and all(self._bot_done(u) for u in self.players if u < 0):
            self._finish()

    def auto_play(self):
        if not self.finished:
            self._finish()

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        self.players.remove(uid)
        for d in (self.live, self.final, self.start):
            d.pop(uid, None)
        if len([u for u in self.players if u > 0]) < 1 or len(self.players) < 2:
            self.finished = True
            hum = [u for u in self.players if u > 0]
            self.winner = hum[0] if hum else None

    def public_state(self):
        sc = self._scores()
        return {"kind": "showdown", "arc": self.arc, "left": round(max(0.0, TOTAL - (self.clock() - self.t0)), 1),
                "players": [{"uid": u, "score": sc[u], "final": (u in self.final) or (u < 0 and self._bot_done(u)), "started": u in self.start or u < 0}
                            for u in self.players],
                "turn": self.current(), "winner": self.winner, "draw": self.draw}


def make(key, arc):
    return type("Showdown_" + key, (ShowdownGame,), {"name": key, "arc": arc})
