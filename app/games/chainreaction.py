"""Chain Reaction: place orbs on a grid; a cell that reaches its critical mass explodes into its neighbours and
converts them. Last player with orbs on the board wins. 2-4 players, turn based."""
from __future__ import annotations

import random

from .base import BaseGame, GameError

COLS, ROWS = 6, 8
MAX_WAVES = 80          # chain animation frames kept for the client
MAX_STEPS = 4000        # hard stop for pathological chains


def neighbours(i):
    r, c = divmod(i, COLS)
    out = []
    if r > 0:
        out.append(i - COLS)
    if r < ROWS - 1:
        out.append(i + COLS)
    if c > 0:
        out.append(i - 1)
    if c < COLS - 1:
        out.append(i + 1)
    return out


NB = [neighbours(i) for i in range(COLS * ROWS)]
CAP = [len(n) for n in NB]


class ChainReactionGame(BaseGame):
    name = "chainreaction"
    min_players = 2
    max_players = 4

    def __init__(self, players, rng=None):
        if not 2 <= len(players) <= 4:
            raise ValueError("Chain Reaction needs 2-4 players")
        self.rng = rng or random.SystemRandom()
        self.players = list(players)
        self.owner = [-1] * (COLS * ROWS)      # index into self.order, -1 = empty
        self.count = [0] * (COLS * ROWS)
        self.order = list(players)             # colour index of each player is fixed for the whole game
        self.alive = set(players)
        self.moved = set()
        self.turn_uid = self.players[0]
        self.seq = 0
        self.last_move = None
        self.winner = None
        self.winners = None
        self.finished = False
        self.draw = False

    # ------------------------------------------------------------ helpers
    def current(self):
        return None if self.finished else self.turn_uid

    def colour(self, uid):
        return self.order.index(uid)

    def legal(self, uid):
        ci = self.colour(uid)
        return [i for i in range(COLS * ROWS) if self.owner[i] in (-1, ci)]

    def _snapshot(self):
        return [[self.owner[i], self.count[i]] for i in range(COLS * ROWS)]

    def _orbs_by_player(self):
        out = {u: 0 for u in self.order}
        for i in range(COLS * ROWS):
            if self.owner[i] >= 0:
                out[self.order[self.owner[i]]] += self.count[i]
        return out

    def _only_one_left(self):
        if len(self.moved) < len(self.alive | self.moved) and any(u not in self.moved for u in self.alive):
            return None
        owners = {self.owner[i] for i in range(COLS * ROWS) if self.owner[i] >= 0}
        return next(iter(owners)) if len(owners) == 1 else None

    def _next_turn(self):
        i = self.players.index(self.turn_uid)
        for k in range(1, len(self.players) + 1):
            u = self.players[(i + k) % len(self.players)]
            if u in self.alive:
                self.turn_uid = u
                return

    # ------------------------------------------------------------ actions
    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The game is over")
        if uid != self.turn_uid:
            raise GameError("Not your turn")
        if msg.get("t") != "place":
            raise GameError("Unknown action")
        cell = msg.get("cell")
        if isinstance(cell, bool) or not isinstance(cell, int) or not 0 <= cell < COLS * ROWS:
            raise GameError("Pick a cell")
        if self.owner[cell] not in (-1, self.colour(uid)):
            raise GameError("That cell belongs to someone else")
        self._play(uid, cell)

    def _play(self, uid, cell):
        ci = self.colour(uid)
        self.moved.add(uid)
        self.owner[cell] = ci
        self.count[cell] += 1
        waves, steps = [], 0
        queue = [cell]
        winner_ci = None
        while queue and steps < MAX_STEPS:
            burst = [i for i in dict.fromkeys(queue) if self.count[i] >= CAP[i]]
            queue = []
            if not burst:
                break
            for i in burst:
                steps += 1
                self.count[i] -= CAP[i]
                if self.count[i] == 0:
                    self.owner[i] = -1
                for n in NB[i]:
                    self.owner[n] = ci
                    self.count[n] += 1
                    queue.append(n)
            if len(waves) < MAX_WAVES:
                waves.append({"burst": burst, "board": self._snapshot()})
            winner_ci = self._only_one_left()
            if winner_ci is not None and all(u in self.moved for u in self.alive):
                break
        # eliminate players with no orbs left (only once everyone has had a move)
        orbs = self._orbs_by_player()
        if all(u in self.moved for u in self.alive):
            for u in list(self.alive):
                if orbs[u] == 0:
                    self.alive.discard(u)
        self.seq += 1
        self.last_move = {"seq": self.seq, "uid": uid, "cell": cell, "waves": waves}
        if len(self.alive) == 1:
            self.finished = True
            self.winner = next(iter(self.alive))
            self.last_move["board"] = self._snapshot()
            return
        self._next_turn()

    def _pick(self, uid):
        legal = self.legal(uid)
        ci = self.colour(uid)
        best, score = [], -1e9
        for i in legal:
            s = self.rng.random()
            if self.owner[i] == ci and self.count[i] + 1 >= CAP[i]:
                s += 3          # explode our own nearly-full cells
            elif self.owner[i] == -1:
                s += 2 - (CAP[i] - 2) * 0.3   # corners / edges first
            if any(self.owner[n] not in (-1, ci) and self.count[n] + 1 >= CAP[n] and self.count[i] + 1 < CAP[i] for n in NB[i]):
                s -= 4          # next to an enemy about to blow: don't feed it
            if s > score:
                best, score = [i], s
        return best[0] if best else legal[0]

    def auto_play(self):
        if self.finished:
            return
        self._play(self.turn_uid, self._pick(self.turn_uid))

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        was_turn = self.turn_uid == uid
        self.alive.discard(uid)
        for i in range(COLS * ROWS):
            if self.owner[i] == self.colour(uid):
                self.owner[i], self.count[i] = -1, 0
        if len(self.alive) <= 1:
            self.finished = True
            self.winner = next(iter(self.alive), None)
            return
        if was_turn:
            self._next_turn()

    def public_state(self):
        orbs = self._orbs_by_player()
        return {"kind": "chainreaction", "cols": COLS, "rows": ROWS, "cap": CAP,
                "board": self._snapshot(), "turn": self.current(), "seq": self.seq, "last_move": self.last_move,
                "players": [{"uid": u, "colour": self.colour(u), "orbs": orbs[u], "alive": u in self.alive} for u in self.players],
                "winner": self.winner, "draw": self.draw}
