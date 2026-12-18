import json
import random
import unittest

from app.games.base import GameError
from app.games.cricket2 import BALLS, OVERS, ROSTER, TEAM, CricketMatch


def play_out(g, limit=600):
    n = 0
    while not g.finished and n < limit:
        g.auto_play(); n += 1
    return n


class CricketTests(unittest.TestCase):
    def test_many_seeds_finish_and_serialise(self):
        for seed in range(120):
            g = CricketMatch([1, 2], random.Random(seed))
            play_out(g)
            self.assertTrue(g.finished, seed)
            self.assertTrue(g.winner in (1, 2) or g.draw)
            json.dumps(g.public_state()); json.dumps(g.view(1))
            for inn in g.inns:
                self.assertLessEqual(inn["balls"], OVERS * BALLS)
                self.assertLessEqual(inn["wkts"], TEAM - 1)

    def test_draft_rules(self):
        g = CricketMatch([1, 2], random.Random(3))
        first = g._picker()
        other = 2 if first == 1 else 1
        with self.assertRaises(GameError): g.handle(other, {"t": "pick", "id": "kohli"})
        with self.assertRaises(GameError): g.handle(first, {"t": "pick", "id": "nobody"})
        g.handle(first, {"t": "pick", "id": "kohli"})
        self.assertNotIn("kohli", g.pool)
        with self.assertRaises(GameError): g.handle(g._picker(), {"t": "pick", "id": "kohli"})   # already drafted

    def test_hidden_picks_and_validation(self):
        g = CricketMatch([1, 2], random.Random(5))
        while g.phase != "ball":
            g.auto_play()
        inn = g.inn
        bat, bowl = inn["bat"], inn["bowl"]
        with self.assertRaises(GameError): g.handle(bat, {"t": "ball", "shot": "teleport", "dir": "off"})
        g.handle(bat, {"t": "ball", "shot": "drive", "dir": "off"})
        st = json.dumps(g.public_state())
        self.assertNotIn("drive", st)                                                    # opponent cannot see the pick
        self.assertIn("drive", json.dumps(g.view(bat)))
        self.assertNotIn("drive", json.dumps(g.view(bowl)))
        with self.assertRaises(GameError): g.handle(bat, {"t": "ball", "shot": "cut", "dir": "off"})   # already locked in
        d = g.public_state()["bowl_set"][0]
        g.handle(bowl, {"t": "ball", "delivery": d, "line": "middle"})
        self.assertIsNotNone(g.last_ball)

    def test_bots_play_a_full_match(self):
        g = CricketMatch([1, -1], random.Random(9))
        n = 0
        while not g.finished and n < 800:
            u = g.current()
            if u is None:
                g.auto_play()
            elif u > 0:
                g.handle(u, {"t": "quick"})
            n += 1
        self.assertTrue(g.finished)

    def test_chase_target_and_result_text(self):
        g = CricketMatch([1, 2], random.Random(11)); play_out(g)
        first, second = g.inns
        self.assertEqual(second["target"], first["runs"] + 1)
        if g.winner == second["bat"]:
            self.assertGreaterEqual(second["runs"], second["target"]); self.assertIn("wicket", g.result_text)
        elif g.winner:
            self.assertIn("run", g.result_text)

    def test_leaving_player_forfeits(self):
        g = CricketMatch([1, 2], random.Random(2)); g.remove_player(1)
        self.assertTrue(g.finished); self.assertEqual(g.winner, 2)

    def test_roster_is_sane(self):
        self.assertGreaterEqual(len(ROSTER), 30)
        for r in ROSTER.values():
            self.assertTrue(1 <= r["bat"] <= 99 and 1 <= r["bowl"] <= 99 and r["type"] in ("pace", "swing", "spin"))


if __name__ == "__main__":
    unittest.main()
