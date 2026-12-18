"""Arcade Showdown in the real UI: lobby -> bot -> start -> press PLAY -> game opens inside the room -> live board -> result."""
import asyncio, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa
from playwright.async_api import async_playwright  # noqa
import os

KEYS = os.environ.get("ONLY", "showhighway,showrunner").split(",")


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness(); bad = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            page = await (await b.new_context(viewport=E.VIEW, device_scale_factor=1)).new_page(); await h.attach(page)
            me = h.user("Alex")["id"]
            for key in KEYS:
                room = h.rm.create(me, key, 0)
                await page.goto(f"{E.BASE}/?room={room.code}&dev=Alex")
                await page.wait_for_selector(".lobby .plist", timeout=15000)
                await h.rm.handle(room, me, {"t": "add_bot"})
                await page.click("#start")
                await page.wait_for_selector("#sdplay", timeout=15000)
                await asyncio.sleep(1.2)
                await page.screenshot(path=str(E.OUT / f"{key}_lobby.png"))
                await page.click("#sdplay")
                await page.wait_for_selector("#xc", timeout=5000)
                box = await page.locator("#xc").bounding_box()
                # play for a while: wiggle the pointer / swipe
                cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.7
                for i in range(70):
                    await page.mouse.move(cx, cy); await page.mouse.down()
                    await page.mouse.move(cx + (60 if i % 2 else -60), cy - (40 if i % 3 == 0 else 0), steps=3); await page.mouse.up()
                    await asyncio.sleep(0.12)
                    if i == 30: await page.screenshot(path=str(E.OUT / f"{key}_play.png"))
                    if room.game.final.get(me) is not None or not await page.locator("#xc").count(): break
                for _ in range(300):
                    if room.game.final.get(me) is not None or room.status != "playing": break
                    await asyncio.sleep(0.5)
                    # keep the run going until it ends (runner dies, highway times out)
                    if await page.locator("#xc").count():
                        await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 30, cy, steps=2); await page.mouse.up()
                await asyncio.sleep(1.5)
                st = room.game
                print(key, "live", st.live.get(me), "final", st.final.get(me), "status", room.status)
                if st.final.get(me) is None: bad.append(key + ": no final score recorded")
                await page.screenshot(path=str(E.OUT / f"{key}_after.png"))
                await h.rm.handle(room, me, {"t": "leave"}) if False else None
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6], "| problems:", bad or "none")
    return 1 if (h.errors or bad) else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
