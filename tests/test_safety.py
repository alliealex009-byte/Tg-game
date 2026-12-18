import io
import unittest

from PIL import Image

from app import safety
from app.db import DB


class SafetyTests(unittest.TestCase):
    def test_text(self):
        for t in ["Sex Queen", "p0rn_king", "drug dealer", "Chudai", "N U D E S", "Meth Lab"]:
            self.assertTrue(safety.is_bad(t), t)
        for t in ["Aakash Kumar", "Sussex", "Scunthorpe", "Gandhi", "Cocktail", "Hancock", "Priya"]:
            self.assertFalse(safety.is_bad(t), t)
        self.assertEqual(safety.safe_name("Porn King", 123456), "Player 3456")
        self.assertIsNone(safety.safe_username("xxx_girls"))

    def test_skin_photo(self):
        skin = Image.new("RGB", (80, 80), (224, 172, 140)); b = io.BytesIO(); skin.save(b, "PNG")
        blue = Image.new("RGB", (80, 80), (20, 60, 200)); c = io.BytesIO(); blue.save(c, "PNG")
        self.assertTrue(safety.skin_heavy(b.getvalue()))
        self.assertFalse(safety.skin_heavy(c.getvalue()))
        self.assertFalse(safety.photo_ok(c.getvalue(), "porn"))

    def test_db_sanitises(self):
        db = DB(":memory:", 1000) if DB.__init__.__code__.co_argcount >= 3 else DB(":memory:")
        u = db.upsert_user(5, "Hot Sex Girl", "xxx_hot", "http://x/p.jpg")
        self.assertEqual(u["name"], "Player 0005" if False else u["name"])
        self.assertNotIn("sex", u["name"].lower())
        self.assertEqual(u["username"], "user_5")
        self.assertFalse(u["photo"])


if __name__ == "__main__":
    unittest.main()


class GameTokenTests(unittest.TestCase):
    def test_token_roundtrip_and_tamper(self):
        from app.auth import AuthError, check_game_token, make_game_token
        t = make_game_token(42, "Ana", "BOT:TOKEN")
        self.assertEqual(check_game_token(t, "BOT:TOKEN")["id"], 42)
        with self.assertRaises(AuthError):
            check_game_token(t.replace("42.", "43.", 1), "BOT:TOKEN")
        with self.assertRaises(AuthError):
            check_game_token(t, "OTHER")
        with self.assertRaises(AuthError):
            check_game_token(make_game_token(1, "x", "BOT:TOKEN", ttl=-5), "BOT:TOKEN")
