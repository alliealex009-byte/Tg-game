"""Human-style play of the polished Tank Duel / Car Racing / Dominoes clients: real pointer input, assert it reaches the engine."""
import asyncio
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402


async def start(h, b, key):
    ctx = await b.new_context(viewport=E.VIEW, device_scale_factor=2)
    page = await ctx.new_page()
    await h.attach(page)
    me = h.user("Alex")["id"]
    room = h.rm.create(me, key, 0)
    await page.goto(f"{E.BASE}/?room={room.code}&dev=Alex")
    await page.wait_for_selector(".lobby .plist", timeout=15000)
    await h.rm.handle(room, me, {"t": "add_bot"})
    await asyncio.sleep(0.4)
    room.turn_seconds = 90
    await page.click("#start")
    await page.wait_for_selector("#screen-game.active", timeout=15000)
    return page, room, me


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness()
    fails = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            # ---- tank: wait for my turn, drag to aim, FIRE
            page, room, me = await start(h, b, "tank")
            for _ in range(80):                       # my turn AND the opponent's shot animation has finished
                if room.game.current() == me and not await page.evaluate("HUB.S.ui.busy"):
                    break
                await asyncio.sleep(0.25)
            await asyncio.sleep(0.5)
            box = await page.locator("#tk2c").bounding_box()
            tx = await page.evaluate("(() => { const t = HUB.S.ui.T.tanks.find(q => q.uid === HUB.S.room.you); return [(t.x + 0.5) * HUB.S.ui.T.sc, HUB.S.ui.T.cv.h - (t.gy + 0.9) * HUB.S.ui.T.sc]; })()")
            await page.mouse.move(box["x"] + tx[0], box["y"] + tx[1]); await page.mouse.down()
            await page.mouse.move(box["x"] + tx[0] + 120, box["y"] + tx[1] - 120, steps=6)
            await asyncio.sleep(0.3)
            ang = await page.inner_text("#tk2a"); pw = await page.inner_text("#tk2p")
            await page.mouse.up()
            await page.screenshot(path=str(E.OUT / "tank_aim.png"))   # after release: a screenshot mid-drag fires stray pointer events
            if (ang, pw) == ("45°", "70"):
                fails.append("tank drag did not change the aim")
            await page.click("#tk2f")
            await asyncio.sleep(1.2)
            await page.screenshot(path=str(E.OUT / "tank_flight.png"))
            ls = room.game.last_shot
            print("tank fired:", ls and (ls["angle"], ls["power"], ls["kind"]), "ui:", ang, pw)
            if not ls or ls["uid"] != me or abs(ls["angle"] - int(ang.rstrip("°"))) > 1 or abs(ls["power"] - int(pw)) > 1:
                fails.append("tank shot did not reach server with the aimed angle")
            await asyncio.sleep(3.5)
            await page.screenshot(path=str(E.OUT / "tank_after.png"))
            # ---- race: tap Nitro
            page, room, me = await start(h, b, "race")
            await asyncio.sleep(0.8)
            await page.click(".rc2-g[data-g=nitro]")
            await asyncio.sleep(2.2)
            await page.screenshot(path=str(E.OUT / "race_nitro.png"))
            print("race round:", room.game.round, "pos:", dict(room.game.pos))
            if room.game.round < 1 or room.game.pos[me] < 1:
                fails.append("race gear did not advance the car")
            # ---- dominoes: tap a playable tile (or draw)
            page, room, me = await start(h, b, "dominoes")
            for _ in range(60):
                if room.game.current() == me:
                    break
                await asyncio.sleep(0.25)
            await asyncio.sleep(0.8)
            before = len(room.game.chain)
            ok = page.locator("#dmhand .dm-t.ok")
            if await ok.count():
                bb = await ok.first.bounding_box()
                await page.mouse.click(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
                await asyncio.sleep(0.4)
                if await page.locator("#dmacts button[data-end]").count():
                    bb2 = await page.locator("#dmacts button[data-end]").first.bounding_box(); await page.mouse.click(bb2["x"] + bb2["width"] / 2, bb2["y"] + bb2["height"] / 2)
            else:
                bb3 = await page.locator("#dmacts button").first.bounding_box(); await page.mouse.click(bb3["x"] + bb3["width"] / 2, bb3["y"] + bb3["height"] / 2)
            await asyncio.sleep(1.5)
            await page.screenshot(path=str(E.OUT / "dom_after.png"))
            print("dominoes chain:", before, "->", len(room.game.chain))
            if len(room.game.chain) <= before and not await page.locator("#dmacts button").count():
                fails.append("domino tap did not play")
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", h.errors or "none")
    print("FAILED:", fails or "none")
    return 1 if (fails or h.errors) else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
