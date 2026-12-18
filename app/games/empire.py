"""Empire Wars: a 10-round economy game. Every round each player secretly picks one ECONOMY move (work / buy / invest /
cash out) and one HUSTLE (rob / kill / lay low). Cash can be robbed, invested money cannot, but markets move.
Highest net worth wins (the room's coin pot goes to the winner). 2-6 players."""
from __future__ import annotations

import random

from .base import BaseGame, GameError

ROUNDS = 10
PHASE_SECONDS = 35
START_CASH = 1000
SHOP = {"stall": (400, 60), "taxi": (800, 130), "factory": (2000, 350)}      # cost, income per round
GUARD_COST, GUARD_MAX, GUN_COST = 300, 3, 600
MARKETS = {"bank": (0.02, 0.04), "stocks": (-0.15, 0.20), "crypto": (-0.45, 0.70)}
PCTS = (25, 50, 100)
SELL = 0.7              # assets count 70% of their cost in net worth


class EmpireGame(BaseGame):
    name = "empire"
    min_players = 2
    max_players = 6
    phase_seconds = PHASE_SECONDS

    def __init__(self, players, rng=None):
        if not 2 <= len(players) <= 6:
            raise ValueError("Empire Wars needs 2-6 players")
        self.rng = rng or random.SystemRandom()
        self.players = list(players)
        self.cash = {u: START_CASH for u in self.players}
        self.assets = {u: {k: 0 for k in SHOP} for u in self.players}
        self.guards = {u: 0 for u in self.players}
        self.gun = {u: False for u in self.players}
        self.pos = {u: {k: 0.0 for k in MARKETS} for u in self.players}
        self.hosp = {u: 0 for u in self.players}
        self.round = 0
        self.phase_id = 0
        self.seq = 0
        self.last_round = None
        self.winner = None
        self.winners = None
        self.finished = False
        self.draw = False
        self._new_round()

    # ------------------------------------------------------------ helpers
    def wealth(self, u):
        return self.cash[u] + int(SELL * sum(SHOP[k][0] * n for k, n in self.assets[u].items()))

    def net(self, u):
        return self.wealth(u) + int(sum(self.pos[u].values()))

    def income(self, u):
        base = sum(SHOP[k][1] * n for k, n in self.assets[u].items())
        return base // 2 if self.hosp[u] > 0 else base

    def _new_round(self):
        self.round += 1
        self.phase_id += 1
        self.plans = {}
        for u in self.players:
            if u < 0:
                self.plans[u] = self._bot_plan(u)

    def _pending(self):
        return [u for u in self.players if u not in self.plans]

    def current(self):
        if self.finished:
            return None
        p = self._pending()
        return ([u for u in p if u > 0] or p or [None])[0]

    # ------------------------------------------------------------ planning
    def _clean(self, uid, msg):
        a = msg.get("a") if isinstance(msg.get("a"), dict) else {}
        b = msg.get("b") if isinstance(msg.get("b"), dict) else {}
        ka = a.get("k")
        if ka == "work":
            pa = {"k": "work"}
        elif ka == "buy":
            item = a.get("item")
            if item not in SHOP and item not in ("guard", "gun"):
                raise GameError("Pick something to buy")
            pa = {"k": "buy", "item": item}
        elif ka == "invest":
            if a.get("m") not in MARKETS or a.get("pct") not in PCTS:
                raise GameError("Pick a market and an amount")
            pa = {"k": "invest", "m": a["m"], "pct": a["pct"]}
        elif ka == "cashout":
            pa = {"k": "cashout"}
        else:
            raise GameError("Choose your economy move")
        kb = b.get("k", "lay")
        if kb in ("rob", "kill"):
            t = b.get("target")
            if t not in self.players or t == uid:
                raise GameError("Pick a target")
            pb = {"k": kb, "target": t}
        elif kb == "lay":
            pb = {"k": "lay"}
        else:
            raise GameError("Unknown hustle")
        return {"a": pa, "b": pb}

    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The game is over")
        if uid not in self.players:
            raise GameError("You are not in this game")
        if msg.get("t") != "plan":
            raise GameError("Unknown action")
        if uid in self.plans:
            raise GameError("You already locked in")
        self.plans[uid] = self._clean(uid, msg)
        if not self._pending():
            self._resolve()

    def _bot_plan(self, u):
        r, cash = self.rng, self.cash[u]
        a = {"k": "work"}
        roll = r.random()
        if roll < 0.35 and cash >= 400:
            opts = [k for k, (c, _) in SHOP.items() if c <= cash]
            if opts and self.round <= 7:
                a = {"k": "buy", "item": r.choice(opts)}
        elif roll < 0.5 and self.guards[u] < 2 and cash >= GUARD_COST:
            a = {"k": "buy", "item": "guard"}
        elif roll < 0.6 and not self.gun[u] and cash >= GUN_COST + 200:
            a = {"k": "buy", "item": "gun"}
        elif roll < 0.8 and cash >= 300:
            a = {"k": "invest", "m": r.choice(["bank", "stocks", "stocks", "crypto"]), "pct": r.choice(PCTS)}
        elif roll < 0.9 and sum(self.pos[u].values()) > 0:
            a = {"k": "cashout"}
        b = {"k": "lay"}
        foes = [x for x in self.players if x != u]
        if foes and r.random() < 0.35:
            tgt = max(foes, key=lambda x: self.cash[x] + r.random() * 100)
            b = {"k": "kill" if self.gun[u] and r.random() < 0.4 else "rob", "target": tgt}
        return {"a": a, "b": b}

    # ------------------------------------------------------------ resolve
    def _resolve(self):
        ev = []
        order = list(self.players)
        self.rng.shuffle(order)
        # 1) economy moves
        for u in order:
            pa = self.plans[u]["a"]
            k = pa["k"]
            if k == "work":
                gain = self.rng.randint(110, 170)
                if self.hosp[u] > 0:
                    gain //= 2
                self.cash[u] += gain
                ev.append({"k": "work", "u": u, "amt": gain})
            elif k == "buy":
                it = pa["item"]
                cost = SHOP[it][0] if it in SHOP else GUARD_COST if it == "guard" else GUN_COST
                ok = self.cash[u] >= cost and not (self.hosp[u] > 0) and not (it == "guard" and self.guards[u] >= GUARD_MAX) and not (it == "gun" and self.gun[u])
                if ok:
                    self.cash[u] -= cost
                    if it in SHOP:
                        self.assets[u][it] += 1
                    elif it == "guard":
                        self.guards[u] += 1
                    else:
                        self.gun[u] = True
                ev.append({"k": "buy", "u": u, "item": it, "ok": ok})
            elif k == "invest":
                amt = int(self.cash[u] * pa["pct"] / 100)
                if amt >= 50:
                    self.cash[u] -= amt
                    self.pos[u][pa["m"]] += amt
                    ev.append({"k": "invest", "u": u, "m": pa["m"], "amt": amt})
                else:
                    ev.append({"k": "invest", "u": u, "m": pa["m"], "amt": 0})
            elif k == "cashout":
                tot = int(sum(self.pos[u].values()))
                self.cash[u] += tot
                self.pos[u] = {m: 0.0 for m in MARKETS}
                ev.append({"k": "cashout", "u": u, "amt": tot})
        # 2) markets move
        market = {}
        for m, (lo, hi) in MARKETS.items():
            ch = round(self.rng.uniform(lo, hi), 3)
            market[m] = ch
            for u in self.players:
                self.pos[u][m] *= 1 + ch
        # 3) hustles
        for u in order:
            pb = self.plans[u]["b"]
            if pb["k"] == "lay" or self.hosp[u] > 0:
                continue
            t = pb["target"]
            g = self.guards[t]
            if pb["k"] == "rob":
                p = max(0.1, min(0.75, 0.6 - 0.15 * g))
                if self.rng.random() < p and self.cash[t] >= 100:
                    amt = int(self.cash[t] * self.rng.uniform(0.2, 0.3))
                    self.cash[t] -= amt
                    self.cash[u] += amt
                    ev.append({"k": "rob", "u": u, "t": t, "ok": True, "amt": amt})
                else:
                    fine = min(self.cash[u], max(50, int(self.cash[u] * 0.1)))
                    self.cash[u] -= fine
                    self.cash[t] += fine
                    ev.append({"k": "rob", "u": u, "t": t, "ok": False, "amt": fine})
            else:       # kill
                if not self.gun[u]:
                    ev.append({"k": "kill", "u": u, "t": t, "ok": False, "amt": 0, "nogun": True})
                    continue
                p = max(0.1, min(0.7, 0.55 - 0.12 * g))
                if self.rng.random() < p:
                    loot = int(self.cash[t] * 0.2)
                    self.cash[t] -= loot
                    self.cash[u] += loot
                    self.hosp[t] = 2
                    ev.append({"k": "kill", "u": u, "t": t, "ok": True, "amt": loot})
                else:
                    self.gun[u] = False
                    self.hosp[u] = max(self.hosp[u], 2)
                    ev.append({"k": "kill", "u": u, "t": t, "ok": False, "amt": 0})
        # 4) passive income, hospital timers
        inc = {}
        for u in self.players:
            inc[u] = self.income(u)
            self.cash[u] += inc[u]
            if self.hosp[u] > 0:
                self.hosp[u] -= 1
        self.seq += 1
        self.last_round = {"seq": self.seq, "round": self.round, "events": ev, "market": market, "income": inc,
                           "net": {u: self.net(u) for u in self.players}}
        if self.round >= ROUNDS:
            self.finished = True
            top = max(self.net(u) for u in self.players)
            lead = [u for u in self.players if self.net(u) == top]
            if len(lead) == 1:
                self.winner = lead[0]
            else:
                self.draw = True
            return
        self._new_round()

    def auto_play(self):
        if self.finished:
            return
        for u in self.players:
            self.plans.setdefault(u, {"a": {"k": "work"}, "b": {"k": "lay"}})
        self._resolve()

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        for d in (self.cash, self.assets, self.guards, self.gun, self.pos, self.hosp, self.plans):
            d.pop(uid, None)
        self.players.remove(uid)
        if len(self.players) < 2 or all(u < 0 for u in self.players):
            self.finished = True
            self.winner = max(self.players, key=self.net) if self.players else None
            return
        if not self._pending():
            self._resolve()

    # ------------------------------------------------------------ views
    def public_state(self):
        return {"kind": "empire", "round": self.round, "rounds": ROUNDS, "shop": {k: list(v) for k, v in SHOP.items()},
                "guard_cost": GUARD_COST, "gun_cost": GUN_COST, "turn": self.current(),
                "players": [{"uid": u, "cash": self.cash[u], "wealth": self.wealth(u), "assets": dict(self.assets[u]), "guards": self.guards[u],
                             "hosp": self.hosp[u], "locked": u in self.plans} for u in self.players],
                "last_round": self.last_round, "winner": self.winner, "draw": self.draw}

    def view(self, uid):
        st = self.public_state()
        if uid in self.players:
            st["me"] = {"pos": {m: int(v) for m, v in self.pos[uid].items()}, "gun": self.gun[uid], "net": self.net(uid), "income": self.income(uid)}
        if self.finished:
            st["nets"] = {u: self.net(u) for u in self.players}
        return st
