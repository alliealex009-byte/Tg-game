import asyncio
import random
import sys
import types
import unittest

# the feed imports aiogram lazily; stub it for environments without the package
if "aiogram" not in sys.modules:
    try:
        import aiogram  # noqa: F401
    except ImportError:
        m = types.ModuleType("aiogram"); t = types.ModuleType("aiogram.types")
        t.BufferedInputFile = lambda b, n: ("file", len(b)); t.InputMediaPhoto = lambda **k: ("media", k)
        sys.modules["aiogram"], sys.modules["aiogram.types"] = m, t

_t = sys.modules.get("aiogram.types")
for _n, _v in (("BufferedInputFile", lambda b, n: ("file", len(b))), ("InputMediaPhoto", lambda **k: ("media", k))):
    if _t is not None and not hasattr(_t, _n):
        setattr(_t, _n, _v)

from app import scribble_feed
from app.games.scribble import ScribbleGame


class Bot:
    def __init__(self): self.calls = []
    async def send_photo(self, cid, photo, caption=None, reply_markup=None):
        self.calls.append(("send", caption)); return types.SimpleNamespace(message_id=7)
    async def edit_message_media(self, **k): self.calls.append(("media", k["media"]))
    async def edit_message_caption(self, **k): self.calls.append(("cap", k["caption"]))
    async def send_message(self, cid, text, **k): self.calls.append(("msg", text))


class Room:
    status = "playing"
    def __init__(self, g): self.game = g; self.players = [types.SimpleNamespace(uid=u, name=f"P{u}") for u in g.players]
    def player(self, u): return next((p for p in self.players if p.uid == u), None)


class FeedTests(unittest.TestCase):
    def test_render_png(self):
        png = scribble_feed.render([{"c": "#e53935", "w": 4, "p": [[.1, .1], [.9, .9]]}])
        self.assertTrue(png.startswith(b"\x89PNG"))

    def test_feed_posts_and_finishes(self):
        g = ScribbleGame([1, 2], random.Random(1))
        room = Room(g); bot = Bot()
        scribble_feed.EDIT_EVERY = 0
        async def go():
            task = asyncio.create_task(scribble_feed.run(bot, room, -100))
            await asyncio.sleep(2)
            g.handle(g.drawer, {"t": "stroke", "id": 1, "p": [[.1, .1], [.5, .5]], "c": "#111111", "w": 4})
            await asyncio.sleep(2)
            while not g.finished:
                g.auto_play()
            await asyncio.sleep(2.5)
            await asyncio.wait_for(task, 3)
        asyncio.run(go())
        kinds = [c[0] for c in bot.calls]
        self.assertEqual(kinds[0], "send")
        self.assertIn("media", kinds)
        self.assertIn("cap", kinds)


if __name__ == "__main__":
    unittest.main()
