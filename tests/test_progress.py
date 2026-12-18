import unittest
from app.db import DB
from app.progress import Progress, level_of, level_floor


class Clk:
    t = 1_800_000_000.0
    def __call__(self): return self.t


class ProgressTests(unittest.TestCase):
    def setUp(self):
        self.db = DB(":memory:"); self.clk = Clk(); self.p = Progress(self.db, self.clk)
        self.db.on_match = self.p.on_match
        self.db.upsert_user(1, "A", "a", None); self.db.upsert_user(2, "B", "b", None)

    def test_levels(self):
        self.assertEqual(level_of(0), 1); self.assertEqual(level_of(100), 2); self.assertEqual(level_of(400), 3)
        self.assertEqual(level_floor(3), 400)

    def test_three_distinct_kind_missions(self):
        ids = self.p.today_ids(1)
        self.assertEqual(len(ids), 3); self.assertEqual(len(set(ids)), 3)
        self.assertEqual(ids, self.p.today_ids(1))

    def test_arcade_gives_xp_and_progress(self):
        for g in ("a", "b", "c", "d", "e", "f"):
            self.p.on_arcade(1, g, 400)
        st = self.p.state(1)
        self.assertGreater(st["xp"], 30)
        for m in st["missions"]:
            if m["id"] in ("arc3", "arc6", "arcd3", "arcd5", "sc100", "sc300"):
                self.assertTrue(m["done"], m)

    def test_claim_once_and_pays(self):
        for day in range(30):
            self.clk.t += 86400
            ids = self.p.today_ids(1)
            if any(i.startswith(("arc", "sc")) for i in ids):
                break
        for g in "abcdef":
            self.p.on_arcade(1, g, 400)
        mid = next(m["id"] for m in self.p.state(1)["missions"] if m["done"])
        before = self.db.get_user(1)["coins"]
        r = self.p.claim(1, mid)
        self.assertEqual(self.db.get_user(1)["coins"], before + r["coins"])
        with self.assertRaises(ValueError): self.p.claim(1, mid)

    def test_cannot_claim_unfinished_or_foreign(self):
        with self.assertRaises(ValueError): self.p.claim(1, "nope")
        mid = self.p.today_ids(1)[0]
        with self.assertRaises(ValueError): self.p.claim(1, mid)

    def test_match_hook_and_weekly(self):
        self.db.record_result("ludo", "R1", 0, [1, 2], 1, 0)
        self.assertEqual(self.db.get_user(1)["xp"], 50); self.assertEqual(self.db.get_user(2)["xp"], 20)
        wk = self.p.state(1)["week"]
        self.assertEqual([r["id"] for r in wk], [1, 2])

    def test_missions_reset_next_day(self):
        self.p.on_arcade(1, "a", 500)
        self.clk.t += 86400
        self.assertTrue(all(m["prog"] == 0 for m in self.p.state(1)["missions"]))


if __name__ == "__main__":
    unittest.main()
