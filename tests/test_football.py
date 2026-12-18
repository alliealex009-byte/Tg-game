import json
import random
import unittest

from app.games.base import GameError
from app.games.football import ROSTER, SQUAD, FootballGame


def play_out(g, limit=900):
    n = 0
    while not g.finished and n < limit:
        g.auto_play(); n += 1
    return n


class FootballTests(unittest.TestCase):
    def test_many_seeds_finish_and_serialise(self):
        for seed in range(60):
            g = FootballGame([1, 2], random.Random(seed))
            play_out(g)
            self.assertTrue(g.finished, seed)
            self.assertTrue(g.winner in (1, 2) or g.draw)
            json.dumps(g.public_state()); json.dumps(g.view(1))

    def test_draft_rules(self):
        g = FootballGame([1, 2], random.Random(1))
        first = g.draft_order[0]
        other = 2 if first == 1 else 1
        with self.assertRaises(GameError):
            g.handle(other, {"t": "pick", "id": "messi"})
        g.handle(first, {"t": "pick", "id": "messi"})
        with self.assertRaises(GameError):
            g.handle(other, {"t": "pick", "id": "messi"})       # already taken
        self.assertIn("messi", g.squad[first])

    def test_squads_valid_and_hidden_picks(self):
        g = FootballGame([1, 2], random.Random(3))
        while g.stage == "draft":
            g.auto_play()
        for u in (1, 2):
            self.assertEqual(len(g.squad[u]), SQUAD)
            self.assertEqual(sum(1 for p in g.squad[u] if ROSTER[p]["role"] == "GK"), 1)
        while g.stage == "play" and not g.finished:
            u = g._pending()[0]
            a = g.attack
            if u == a["team"]:
                g.handle(u, {"t": "act", "act": "short", "who": g._outfield(u)[0]})
            else:
                g.handle(u, {"t": "def", "stance": "hold", "mark": None})
            s = g.public_state()
            self.assertNotIn("act", json.dumps(s["picked"]))
            break

    def test_bad_moves_rejected(self):
        g = FootballGame([1, 2], random.Random(5))
        while g.stage == "draft":
            g.auto_play()
        a = g.attack; att = a["team"]; de = 2 if att == 1 else 1
        with self.assertRaises(GameError):
            g.handle(att, {"t": "act", "act": "cross", "who": g._outfield(att)[0]})   # no cross from own half
        with self.assertRaises(GameError):
            g.handle(de, {"t": "def", "stance": "mark", "mark": None})
        with self.assertRaises(GameError):
            g.handle(de, {"t": "def", "stance": "nonsense", "mark": None})


if __name__ == "__main__":
    unittest.main()
