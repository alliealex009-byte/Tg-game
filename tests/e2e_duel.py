"""Coin / Dice duel through the real UI: plays a few rounds, saves screenshots, fails on JS errors."""
import asyncio
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402


async def one(p, h, kind, sel):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport=E.VIEW, device_scale_factor=2)
    page = await ctx.new_page()
    await h.attach(page)
    me = h.user("Alex")["id"]
    room = h.rm.create(me, kind, 0)
    await page.goto(f"{E.BASE}/?room={room.code}&dev=Alex")
    await page.wait_for_selector(".lobby .plist", timeout=15000)
    await h.rm.handle(room, me, {"t": "add_bot"})
    await page.click("#start")
    await page.wait_for_selector(".du-box", timeout=15000)
    n = 0
    for _ in range(300):
        await asyncio.sleep(0.25)
        if room.status != "playing":
            break
        if await page.evaluate("!!HUB.S.ui.busy"):
            if n < 3:
                await asyncio.sleep(0.5); await page.screenshot(path=str(E.OUT / f"{kind}_anim{n}.png")); n += 1; await asyncio.sleep(1.6)
            continue
        loc = page.locator(sel).first
        if await loc.count() and await loc.is_enabled():
            await loc.click()
    await asyncio.sleep(2.2)
    await page.screenshot(path=str(E.OUT / f"{kind}_end.png"))
    print(kind, room.status)
    await ctx.close(); await b.close()


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness()
    try:
        async with async_playwright() as p:
            await one(p, h, "coinduel", "[data-s='heads']")
            await one(p, h, "diceduel", "[data-r]")
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:5])
    sys.exit(1 if h.errors else 0)

asyncio.run(main())
