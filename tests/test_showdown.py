import unittest
from app.games.base import GameError
from app.games import GAMES, GAME_INFO
from app.games.showdown import TOTAL


class Clk:
    t = 1000.0
    def __call__(self): return self.t


def mk(key="showhighway", players=(1, 2)):
    c = Clk(); return GAMES[key](list(players), clock=c), c


class ShowdownTests(unittest.TestCase):
    def test_registered(self):
        for k in ("showrunner", "showslash", "showgems", "showhighway", "showfox", "showsky", "showzig", "showarch", "showcolor"):
            self.assertIn(k, GAMES); self.assertEqual(GAME_INFO[k]["cat"], "Action")

    def test_must_press_play_first(self):
        g, c = mk()
        with self.assertRaises(GameError): g.handle(1, {"t": "score", "score": 10})

    def test_cap_rejects_impossible_score(self):
        g, c = mk(); g.handle(1, {"t": "begin"}); c.t += 30
        g.handle(1, {"t": "score", "score": 10 ** 9, "final": True})
        self.assertLessEqual(g.final[1], 40 * 30 + 5)

    def test_short_run_is_accepted_but_capped(self):
        g, c = mk(); g.handle(1, {"t": "begin"}); c.t += 2
        g.handle(1, {"t": "score", "score": 5000, "final": True})
        self.assertLessEqual(g.final[1], 40 * 2 + 5)

    def test_highest_wins_and_one_final_run(self):
        g, c = mk(); g.handle(1, {"t": "begin"}); g.handle(2, {"t": "begin"}); c.t += 40
        g.handle(1, {"t": "score", "score": 800, "final": True})
        with self.assertRaises(GameError): g.handle(1, {"t": "score", "score": 900, "final": True})
        self.assertFalse(g.finished)
        g.handle(2, {"t": "score", "score": 500, "final": True})
        self.assertTrue(g.finished); self.assertEqual(g.winner, 1)
        self.assertEqual({p["uid"]: p["score"] for p in g.public_state()["players"]}, {1: 800, 2: 500})

    def test_timeout_uses_last_live_score(self):
        g, c = mk(); g.handle(1, {"t": "begin"}); g.handle(2, {"t": "begin"}); c.t += 30
        g.handle(1, {"t": "score", "score": 300}); g.handle(2, {"t": "score", "score": 100})
        c.t += TOTAL; g.auto_play()
        self.assertTrue(g.finished); self.assertEqual(g.winner, 1)

    def test_tie_is_draw_and_nobody_played_is_draw(self):
        g, c = mk(); c.t += TOTAL; g.auto_play()
        self.assertTrue(g.draw and g.winner is None)

    def test_bot_opponent_finishes(self):
        g, c = mk("showgems", (1, -1)); g.handle(1, {"t": "begin"}); c.t += 30
        g.handle(1, {"t": "score", "score": 1500, "final": True})
        self.assertFalse(g.finished)
        c.t += 90; g.bot_event()
        self.assertTrue(g.finished)

    def test_bad_input(self):
        g, c = mk(); g.handle(1, {"t": "begin"})
        for bad in (True, "9", None, float("nan")):
            with self.assertRaises(GameError): g.handle(1, {"t": "score", "score": bad})
        with self.assertRaises(GameError): g.handle(3, {"t": "begin"})

    def test_leaving_finishes_two_player_game(self):
        g, c = mk(); g.remove_player(2); self.assertTrue(g.finished); self.assertEqual(g.winner, 1)


if __name__ == "__main__":
    unittest.main()
