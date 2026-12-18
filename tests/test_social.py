import json
import random
import unittest

from app.games import GAMES, GAME_INFO, LISTED, REMOVED
from app.games.base import GameError
from app.games.chainreaction import CAP, COLS, ChainReactionGame
from app.games.imposter import ImposterGame
from app.games.npat import NpatGame, valid_answer
from app.games.oddone import OddOneGame
from app.games.truthdare import TruthDareGame

NEW = ("chainreaction", "npat", "oddone", "imposter", "truthdare")


class Registry(unittest.TestCase):
    def test_new_games_registered_and_listed(self):
        for k in NEW:
            self.assertIn(k, GAMES)
            self.assertIn(k, LISTED)
            self.assertEqual(GAME_INFO[k]["cmd"], k)       # /chainreaction, /npat ...

    def test_retired_games_are_gone(self):
        for k in REMOVED:
            self.assertNotIn(k, GAMES)
            self.assertNotIn(k, GAME_INFO)
            self.assertNotIn(k, LISTED)
        self.assertEqual(len(REMOVED), 30)

    def test_command_names(self):
        self.assertEqual(GAME_INFO["ludo"]["cmd"], "ludo")
        self.assertEqual(GAME_INFO["uno"]["cmd"], "uno")
        self.assertEqual(GAME_INFO["ludo"]["legacy_cmd"], "playludo")
        cmds = [i["cmd"] for i in GAME_INFO.values()]
        self.assertEqual(len(cmds), len(set(cmds)))


class ChainReaction(unittest.TestCase):
    def test_critical_mass_and_conversion(self):
        g = ChainReactionGame([1, 2], rng=random.Random(1))
        g.handle(1, {"t": "place", "cell": 0})          # corner: cap 2
        g.handle(2, {"t": "place", "cell": 1})          # next to the corner
        self.assertEqual(CAP[0], 2)
        g.handle(1, {"t": "place", "cell": 0})          # corner now holds 2 -> explodes
        self.assertEqual(g.count[0], 0)
        self.assertEqual(g.owner[1], g.colour(1))       # neighbour converted
        self.assertEqual(g.count[1], 2)                 # 1 old orb + 1 new
        self.assertEqual(g.owner[COLS], g.colour(1))
        self.assertTrue(g.last_move["waves"])

    def test_rules(self):
        g = ChainReactionGame([1, 2], rng=random.Random(1))
        with self.assertRaises(GameError):
            g.handle(2, {"t": "place", "cell": 5})      # not your turn
        g.handle(1, {"t": "place", "cell": 5})
        with self.assertRaises(GameError):
            g.handle(2, {"t": "place", "cell": 5})      # opponent's cell
        with self.assertRaises(GameError):
            g.handle(2, {"t": "place", "cell": 999})

    def test_full_games_finish(self):
        for seed in range(120):
            n = random.Random(seed).choice([2, 3, 4])
            g = ChainReactionGame(list(range(1, n + 1)), rng=random.Random(seed))
            steps = 0
            while not g.finished and steps < 800:
                g.auto_play()
                json.dumps(g.public_state())
                steps += 1
            self.assertTrue(g.finished, seed)
            self.assertIn(g.winner, g.players)

    def test_leave(self):
        g = ChainReactionGame([1, 2, 3], rng=random.Random(2))
        g.remove_player(2)
        self.assertFalse(g.finished)
        g.remove_player(3)
        self.assertTrue(g.finished)
        self.assertEqual(g.winner, 1)


class Npat(unittest.TestCase):
    def test_validation(self):
        self.assertTrue(valid_answer("Apple", "A"))
        self.assertFalse(valid_answer("Banana", "A"))
        self.assertFalse(valid_answer("A", "A"))
        self.assertFalse(valid_answer("A1b", "A"))
        self.assertFalse(valid_answer("", "A"))

    def test_scoring_unique_vs_shared(self):
        g = NpatGame([1, 2], rng=random.Random(3))
        L = g.letter
        g.handle(1, {"t": "submit", "answers": {"name": L + "aa", "place": L + "bb", "animal": L + "cc", "thing": "zzz"}})
        self.assertEqual(g.round, 0)                    # waiting for player 2
        g.handle(2, {"t": "submit", "answers": {"name": L + "AA", "place": L + "xx", "animal": "", "thing": L + "tt"}})
        lr = g.last_round
        by = {r["uid"]: r for r in lr["rows"]}
        self.assertEqual(by[1]["pts"], 5 + 10 + 10 + 0)      # name shared (case-insensitive), 2 unique, thing wrong letter
        self.assertEqual(by[2]["pts"], 5 + 10 + 0 + 10)
        self.assertEqual(g.round, 1)

    def test_drafts_used_on_timeout_and_hidden(self):
        g = NpatGame([1, 2], rng=random.Random(4))
        L = g.letter
        g.handle(1, {"t": "draft", "answers": {"name": L + "oo"}})
        self.assertNotIn(L + "oo", json.dumps(g.view(2)))
        g.auto_play()
        self.assertEqual({r["uid"]: r["pts"] for r in g.last_round["rows"]}[1], 10)

    def test_full_games_with_bots(self):
        for seed in range(60):
            g = NpatGame([1, -1, -2], rng=random.Random(seed))
            while not g.finished:
                g.auto_play()
                json.dumps(g.public_state())
            self.assertEqual(g.round, 5)


class OddOne(unittest.TestCase):
    def mk(self, players=(1, 2), seed=5):
        t = [100.0]
        g = OddOneGame(list(players), rng=random.Random(seed), clock=lambda: t[0])
        g.t0 = 0.0
        return g, t

    def test_grid_has_one_odd(self):
        g, _ = self.mk()
        st = g.public_state()
        self.assertEqual(len(st["grid"]), st["size"] ** 2)
        self.assertEqual(sum(1 for c in st["grid"] if c == st["grid"][g.target]), 1)

    def test_order_points_and_lockout(self):
        g, _ = self.mk((1, 2, 3))
        tgt = g.target
        g.handle(1, {"t": "tap", "cell": (tgt + 1) % g.cells})
        self.assertIn(1, g.out)
        with self.assertRaises(GameError):
            g.handle(1, {"t": "tap", "cell": tgt})
        g.handle(2, {"t": "tap", "cell": tgt})
        g.handle(3, {"t": "tap", "cell": tgt})
        lr = g.last_round
        self.assertEqual(lr["order"], [2, 3])
        self.assertEqual(g.score[2], 3)
        self.assertEqual(g.score[3], 2)
        self.assertEqual(g.round, 2)

    def test_full_games(self):
        for seed in range(60):
            g, _ = self.mk((1, 2, -1), seed)
            n = 0
            while not g.finished and n < 60:
                try:
                    g.handle(1, {"t": "tap", "cell": g.target})
                except GameError:
                    pass
                g.auto_play()
                json.dumps(g.public_state())
                n += 1
            self.assertTrue(g.finished)


class Imposter(unittest.TestCase):
    def test_roles_are_hidden(self):
        g = ImposterGame([1, 2, 3], rng=random.Random(6))
        imp = g.imposter
        crew = [u for u in g.players if u != imp]
        self.assertIsNone(g.view(imp)["me"]["word"])
        self.assertEqual(g.view(crew[0])["me"]["word"], g.word)
        self.assertNotIn(g.word, json.dumps(g.view(imp)))
        self.assertNotIn(g.word, json.dumps(g.public_state()))

    def test_clue_rules(self):
        g = ImposterGame([1, 2, 3], rng=random.Random(6))
        u = g.current()
        with self.assertRaises(GameError):
            g.handle(next(x for x in g.players if x != u), {"t": "clue", "text": "hello"})
        with self.assertRaises(GameError):
            g.handle(u, {"t": "clue", "text": "two words"})
        if u != g.imposter:
            with self.assertRaises(GameError):
                g.handle(u, {"t": "clue", "text": g.word})
        g.handle(u, {"t": "clue", "text": "hello"})
        self.assertEqual(len(g.clues), 1)

    def play_round(self, g, vote_imposter):
        for _ in range(len(g.players)):
            g.handle(g.current(), {"t": "clue", "text": "hello"})
        self.assertEqual(g.phase, "vote")
        for u in list(g.players):
            tgt = g.imposter if vote_imposter and u != g.imposter else next(x for x in g.players if x not in (u, g.imposter))
            if u == g.imposter:
                tgt = next(x for x in g.players if x != u)
            g.handle(u, {"t": "vote", "target": tgt})

    def test_uncaught_imposter_wins(self):
        g = ImposterGame([1, 2, 3, 4], rng=random.Random(7))
        imp = g.imposter
        self.play_round(g, vote_imposter=False)
        self.assertEqual(g.round, 2)
        self.assertEqual(g.score[imp], 4)

    def test_caught_then_guess(self):
        g = ImposterGame([1, 2, 3, 4], rng=random.Random(8))
        imp, word = g.imposter, g.word
        self.play_round(g, vote_imposter=True)
        self.assertEqual(g.phase, "guess")
        g.handle(imp, {"t": "guess", "text": word.lower()})
        self.assertTrue(g.last_round["imposter_won"])
        self.assertEqual(g.score[imp], 3)

    def test_caught_wrong_guess_crew_scores(self):
        g = ImposterGame([1, 2, 3, 4], rng=random.Random(9))
        imp = g.imposter
        self.play_round(g, vote_imposter=True)
        g.handle(imp, {"t": "guess", "text": "nothing"})
        self.assertFalse(g.last_round["imposter_won"])
        self.assertTrue(all(g.score[u] >= 3 for u in g.players if u != imp))

    def test_full_games_with_bots_and_timeouts(self):
        for seed in range(150):
            ps = [1] + [-i for i in range(1, random.Random(seed).choice([3, 4, 5]))]
            g = ImposterGame(ps, rng=random.Random(seed))
            n = 0
            while not g.finished and n < 500:
                g.auto_play()
                for u in ps:
                    json.dumps(g.view(u))
                n += 1
            self.assertTrue(g.finished, seed)

    def test_leave_voids_round(self):
        g = ImposterGame([1, 2, 3, 4], rng=random.Random(2))
        g.remove_player(4)
        self.assertEqual(g.round, 1)
        self.assertEqual(len(g.clues), 0)
        g.remove_player(3)
        self.assertTrue(g.finished)


class TruthDare(unittest.TestCase):
    def test_flow_and_scoring(self):
        g = TruthDareGame([1, 2, 3], rng=random.Random(10))
        t = g.target
        others = [u for u in g.players if u != t]
        with self.assertRaises(GameError):
            g.handle(others[0], {"t": "choose", "kind": "dare"})
        g.handle(t, {"t": "choose", "kind": "dare"})
        self.assertTrue(g.card)
        g.handle(t, {"t": "done"})
        with self.assertRaises(GameError):
            g.handle(t, {"t": "judge", "ok": True})
        g.handle(others[0], {"t": "judge", "ok": True})
        g.handle(others[1], {"t": "judge", "ok": False})      # tie counts as approved
        self.assertEqual(g.score[t], 3)
        self.assertEqual(g.done_turns, 1)

    def test_skip_costs_a_point_and_fake_scores_nothing(self):
        g = TruthDareGame([1, 2, 3], rng=random.Random(11))
        t = g.target
        g.handle(t, {"t": "choose", "kind": "truth"})
        g.handle(t, {"t": "skip"})
        self.assertEqual(g.score[t], -1)
        t2 = g.target
        g.handle(t2, {"t": "choose", "kind": "truth"})
        g.handle(t2, {"t": "done"})
        for u in g.players:
            if u != t2:
                g.handle(u, {"t": "judge", "ok": False})
        self.assertEqual(g.score[t2], 0)

    def test_everyone_gets_turns(self):
        for seed in range(80):
            n = random.Random(seed).choice([2, 3, 5, 8])
            g = TruthDareGame([1] + [-i for i in range(1, n)], rng=random.Random(seed))
            k = 0
            while not g.finished and k < 500:
                g.auto_play()
                json.dumps(g.public_state())
                k += 1
            self.assertTrue(g.finished)
            self.assertTrue(all(t >= 1 for t in g.turns.values()), (seed, g.turns))

    def test_leave(self):
        g = TruthDareGame([1, 2], rng=random.Random(1))
        g.remove_player(2)
        self.assertTrue(g.finished)


if __name__ == "__main__":
    unittest.main()
