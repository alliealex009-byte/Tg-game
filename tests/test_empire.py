import random
import unittest

from app.games import GAMES, GAME_INFO
from app.games.base import GameError
from app.games.empire import EmpireGame, ROUNDS

PLAN = lambda a, b=None: {"t": "plan", "a": a, "b": b or {"k": "lay"}}


class EmpireTests(unittest.TestCase):
    def mk(self, n=2, seed=1):
        return EmpireGame(list(range(1, n + 1)), random.Random(seed))

    def test_registered(self):
        self.assertIn("empire", GAMES)
        self.assertEqual(GAME_INFO["empire"]["cmd"], "empire")

    def test_work_and_resolve(self):
        g = self.mk()
        g.handle(1, PLAN({"k": "work"}))
        self.assertEqual(g.round, 1)
        g.handle(2, PLAN({"k": "work"}))
        self.assertEqual(g.round, 2)
        self.assertGreater(g.cash[1], 1000)

    def test_double_lock_and_bad_input(self):
        g = self.mk()
        g.handle(1, PLAN({"k": "work"}))
        with self.assertRaises(GameError):
            g.handle(1, PLAN({"k": "work"}))
        with self.assertRaises(GameError):
            g.handle(2, PLAN({"k": "buy", "item": "xx"}))
        with self.assertRaises(GameError):
            g.handle(2, PLAN({"k": "work"}, {"k": "rob", "target": 2}))

    def test_buy_and_guard_cap(self):
        g = self.mk()
        g.handle(1, PLAN({"k": "buy", "item": "stall"}))
        g.handle(2, PLAN({"k": "work"}))
        self.assertEqual(g.assets[1]["stall"], 1)
        self.assertEqual(g.cash[1], 1000 - 400 + 60)

    def test_invested_money_safe_from_rob(self):
        g = self.mk()
        g.handle(1, PLAN({"k": "invest", "m": "bank", "pct": 100}))
        g.handle(2, PLAN({"k": "work"}, {"k": "rob", "target": 1}))
        self.assertGreaterEqual(g.cash[1], 0)
        self.assertLessEqual(g.cash[2], 1000 + 170)   # nothing was stolen from the invested money

    def test_kill_needs_gun(self):
        g = self.mk()
        g.handle(1, PLAN({"k": "work"}, {"k": "kill", "target": 2}))
        g.handle(2, PLAN({"k": "work"}))
        self.assertEqual(g.hosp[2], 0)

    def test_hidden_info(self):
        g = self.mk()
        g.handle(1, PLAN({"k": "invest", "m": "crypto", "pct": 50}))
        self.assertEqual(g.view(2)["me"]["pos"]["crypto"], 0)
        self.assertNotIn("me", g.view(99))
        self.assertIn("me", g.view(1))
        self.assertNotIn("pos", str(g.public_state()["players"]))

    def test_full_games(self):
        for seed in range(60):
            n = 2 + seed % 5
            g = EmpireGame([1] + [-i for i in range(1, n)], random.Random(seed))
            for _ in range(ROUNDS + 2):
                if g.finished:
                    break
                try:
                    g.handle(1, PLAN({"k": "work"}))
                except GameError:
                    g.auto_play()
            self.assertTrue(g.finished)
            self.assertTrue(all(c >= 0 for c in g.cash.values()))
            self.assertTrue(g.winner is not None or g.draw)

    def test_remove_player(self):
        g = self.mk(3)
        g.remove_player(3)
        g.handle(1, PLAN({"k": "work"}))
        g.handle(2, PLAN({"k": "work"}))
        self.assertEqual(g.round, 2)


if __name__ == "__main__":
    unittest.main()
