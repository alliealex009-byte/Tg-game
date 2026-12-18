"""Gem Match (plays real moves via hint finder + pointer swipes) and Highway Racer (steers with the pointer)."""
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
            box = await open_game(page, "match3"); await asyncio.sleep(1.5)
            await page.screenshot(path=str(E.OUT / "match3_a.png"))
            k = box["width"] / 340
            played = 0
            for _ in range(40):
                for _ in range(40):
                    if await page.evaluate("HUB.arc.dbg.match3.phase()") == "idle": break
                    await asyncio.sleep(0.12)
                mv = await page.evaluate("HUB.arc.dbg.match3.move()")
                if not mv: continue
                (r1, c1), (r2, c2) = mv
                cs, gx, gy = 40, 10, 156
                x1, y1 = box["x"] + (gx + c1 * cs + 20) * k, box["y"] + (gy + r1 * cs + 20) * k
                x2, y2 = box["x"] + (gx + c2 * cs + 20) * k, box["y"] + (gy + r2 * cs + 20) * k
                await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, steps=4); await page.mouse.up()
                played += 1
                if played == 6: await asyncio.sleep(0.45); await page.screenshot(path=str(E.OUT / "match3_b.png"))
            await asyncio.sleep(1)
            st = await page.evaluate("({t:HUB.arc.dbg.match3.total(),lv:HUB.arc.dbg.match3.lv(),m:HUB.arc.dbg.match3.moves(),ph:HUB.arc.dbg.match3.phase(),sp:HUB.arc.dbg.match3.special()})")
            print("match3", played, st)
            await page.screenshot(path=str(E.OUT / "match3_c.png"))
            if st["t"] <= 0: bad.append("match3 scored nothing")
            box = await open_game(page, "highway"); await asyncio.sleep(0.8)
            await page.screenshot(path=str(E.OUT / "hwy_a.png"))
            cx = box["x"] + box["width"] * 0.5; cy = box["y"] + box["height"] * 0.8
            await page.mouse.move(cx, cy); await page.mouse.down()
            for i in range(60):
                await page.mouse.move(cx + 40 * (1 if (i // 15) % 2 == 0 else -1), cy, steps=2); await asyncio.sleep(0.1)
                if i == 20: await page.screenshot(path=str(E.OUT / "hwy_b.png"))
                if i == 45: await page.screenshot(path=str(E.OUT / "hwy_c.png"))
            await page.mouse.up()
            s = await page.evaluate("HUB.arc.dbg.highway.state()"); print("highway", s)
            if not (s["pz"] > 300 and s["px"] == s["px"]): bad.append("highway not moving")
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6], "| problems:", bad or "none")
    return 1 if (h.errors or bad) else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
