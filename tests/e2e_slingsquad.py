"""Sling Squad: level map -> real drag-and-release shots -> result screen; checks all 12 levels are stable; no JS errors."""
import asyncio, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa
from playwright.async_api import async_playwright  # noqa
from e2e_arcade9 import open_game  # noqa


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness(); bad = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            page = await (await b.new_context(viewport=E.VIEW, device_scale_factor=1)).new_page(); await h.attach(page)
            box = await open_game(page, "slingsquad"); await asyncio.sleep(0.6)
            await page.screenshot(path=str(E.OUT / "sq_menu.png"))
            k = box["width"] / 340
            st = await page.evaluate("HUB.arc.dbg.slingsquad.stableAll()"); print("stable levels:", st)
            if not all(st): bad.append("unstable levels " + str([i + 1 for i, v in enumerate(st) if not v]))
            cw = (box["width"] - 56) / 3
            await page.mouse.click(box["x"] + 18 + cw / 2, box["y"] + 118 + 40)
            await asyncio.sleep(1.0)
            if await page.evaluate("HUB.arc.dbg.slingsquad.mode()") != "play": bad.append("level did not start")
            await page.screenshot(path=str(E.OUT / "sq_play0.png"))
            sc = box["width"] / 17; yoff = box["height"] * 0.8 - 12 * sc
            sx, sy = box["x"] + 3.2 * sc, box["y"] + 9.4 * sc + yoff
            shots = [(-1.8, 1.2), (-2.0, 0.9), (-1.9, 1.5), (-2.2, 1.0)]
            for i, (dx, dy) in enumerate(shots):
                for _ in range(40):
                    if await page.evaluate("HUB.arc.dbg.slingsquad.phase()") == "aim": break
                    await asyncio.sleep(0.25)
                await asyncio.sleep(0.8)
                bx, by = box["x"] + (3.2 - 1.8 + 1.8) * sc, sy
                await page.mouse.move(sx, sy); await page.mouse.down()
                await page.mouse.move(sx + dx * sc, sy + dy * sc, steps=6)
                if i == 0: await page.screenshot(path=str(E.OUT / "sq_aim.png"))
                await page.mouse.up(); await asyncio.sleep(0.5)
                if i == 0: await page.screenshot(path=str(E.OUT / "sq_fly.png"))
                await page.mouse.click(sx + 90, sy - 60)
                await asyncio.sleep(0.3)
                if i == 1: await page.screenshot(path=str(E.OUT / "sq_hit.png"))
                for _ in range(60):
                    if await page.evaluate("HUB.arc.dbg.slingsquad.mode()") == "result": break
                    if await page.evaluate("HUB.arc.dbg.slingsquad.phase()") == "aim": break
                    await asyncio.sleep(0.25)
                if await page.evaluate("HUB.arc.dbg.slingsquad.mode()") == "result": break
            await asyncio.sleep(2.5)
            m = await page.evaluate("HUB.arc.dbg.slingsquad.mode()"); print("mode after shots:", m, "enemies", await page.evaluate("HUB.arc.dbg.slingsquad.enemies()"))
            await page.screenshot(path=str(E.OUT / "sq_result.png"))
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6], "| problems:", bad or "none")
    return 1 if (h.errors or bad) else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
