"""Odd One Out: a grid of look-alike emojis hides ONE different one. Tap it first! 1st = 3 pts, 2nd = 2, 3rd+ = 1,
a wrong tap locks you out of the round. 10 rounds, 2-8 players."""
from __future__ import annotations

import random
import time

from .base import BaseGame, GameError

ROUNDS = 10
PHASE_SECONDS = 12
# (common, odd) pairs ordered from easy to nasty
PAIRS = [
    ("🍎", "🍅"), ("🐶", "🐱"), ("🌞", "🌙"), ("😀", "😡"), ("🚗", "🚕"), ("⚽", "🏀"), ("🍕", "🍔"), ("🌸", "🌼"),
    ("😀", "😃"), ("🐶", "🐕"), ("🌕", "🌖"), ("🔴", "🟠"), ("🕐", "🕑"), ("🙂", "🙃"), ("🐻", "🐼"), ("🟦", "🟪"),
    ("😊", "☺️"), ("🔺", "🔻"), ("🥶", "😨"), ("⬛", "◼️"),
]


class OddOneGame(BaseGame):
    name = "oddone"
    min_players = 2
    max_players = 8
    phase_seconds = PHASE_SECONDS

    def __init__(self, players, rng=None, clock=time.monotonic):
        if not 2 <= len(players) <= 8:
            raise ValueError("Odd One Out needs 2-8 players")
        self.rng = rng or random.SystemRandom()
        self.clock = clock
        self.players = list(players)
        self.score = {u: 0 for u in self.players}
        self.round = 0
        self.phase_id = 0
        self.seq = 0
        self.last_round = None
        self.winner = None
        self.winners = None
        self.finished = False
        self.draw = False
        self._start_round()

    def _start_round(self):
        self.round += 1
        self.phase_id += 1
        lvl = min(len(PAIRS) - 1, (self.round - 1) * 2 + self.rng.randint(0, 1))
        self.common, self.odd = PAIRS[lvl]
        if self.rng.random() < 0.5:
            self.common, self.odd = self.odd, self.common   # swap roles now and then
        self.size = 4 if self.round <= 3 else 5 if self.round <= 7 else 6
        self.cells = self.size * self.size
        self.target = self.rng.randrange(self.cells)
        self.grid = [self.common] * self.cells
        self.grid[self.target] = self.odd
        self.t0 = self.clock()
        self.order = []                 # uids that got it right, in order
        self.out = set()                # locked out this round
        self.bot_at = {u: self.t0 + self.rng.uniform(2.5, 7.5) for u in self.players if u < 0}

    def _open(self):
        return [u for u in self.players if u not in self.out and u not in self.order]

    def current(self):
        if self.finished:
            return None
        p = self._open()
        return ([u for u in p if u > 0] or p or self.players or [None])[0]

    # ---- bots answer at a human-ish speed
    def _bot_order(self, before):
        return sorted((t, u) for u, t in self.bot_at.items() if t <= before and u not in self.order and u not in self.out)

    def _bots_up_to(self, now):
        for _t, u in self._bot_order(now):
            self.order.append(u)

    def bot_due(self):
        if self.finished:
            return None
        waiting = [t for u, t in self.bot_at.items() if u not in self.order and u not in self.out]
        return max(0.0, min(waiting) - self.clock()) if waiting else None

    def bot_event(self):
        if self.finished:
            return
        self._bots_up_to(self.clock())
        self._maybe_end()

    def _maybe_end(self):
        if not self.finished and not self._open():
            self._end_round()

    def _end_round(self):
        pts = {}
        for i, u in enumerate(self.order):
            p = 3 if i == 0 else 2 if i == 1 else 1
            self.score[u] += p
            pts[u] = p
        self.seq += 1
        self.last_round = {"seq": self.seq, "round": self.round, "target": self.target, "order": list(self.order), "pts": pts}
        if self.round >= ROUNDS:
            self.finished = True
            top = max(self.score.values())
            lead = [u for u in self.players if self.score[u] == top]
            if len(lead) == 1:
                self.winner = lead[0]
            else:
                self.draw = True
            return
        self._start_round()

    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The game is over")
        if uid not in self.players:
            raise GameError("You are not in this game")
        if msg.get("t") != "tap":
            raise GameError("Unknown action")
        cell = msg.get("cell")
        if isinstance(cell, bool) or not isinstance(cell, int) or not 0 <= cell < self.cells:
            raise GameError("Tap a cell")
        if uid in self.out or uid in self.order:
            raise GameError("You already answered this round")
        now = self.clock()
        self._bots_up_to(now)          # bots that would have answered before this tap go first
        if now - self.t0 < 0.25:
            raise GameError("Too fast!")
        if cell == self.target:
            self.order.append(uid)
        else:
            self.out.add(uid)
        self._maybe_end()

    def auto_play(self):
        if self.finished:
            return
        self._bots_up_to(float("inf"))
        self.out.update(u for u in self.players if u not in self.order)
        self._end_round()

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        self.players.remove(uid)
        self.score.pop(uid, None)
        self.bot_at.pop(uid, None)
        for coll in (self.order,):
            if uid in coll:
                coll.remove(uid)
        self.out.discard(uid)
        if len(self.players) < 2 or all(u < 0 for u in self.players):
            self.finished = True
            self.winner = self.players[0] if self.players else None
            return
        self._maybe_end()

    def public_state(self):
        return {"kind": "oddone", "round": self.round, "rounds": ROUNDS, "size": self.size, "grid": self.grid,
                "players": [{"uid": u, "score": self.score[u], "got": u in self.order, "out": u in self.out} for u in self.players],
                "turn": self.current(), "last_round": self.last_round, "winner": self.winner, "draw": self.draw}
