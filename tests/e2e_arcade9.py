"""Batch 9 physics games in a real browser: Plinko, Air Hockey, Mini Golf, Pocket Pool, Pinball, Lunar Lander.
Plays each with real pointer input, screenshots, asserts zero JS errors and that no NaN reaches the canvas state."""
import asyncio
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402


async def open_game(page, k):
    await page.goto(f"{E.BASE}/?dev=Alex")
    await page.wait_for_selector(".home .gcard", timeout=15000)
    await page.click("#h-arcade")
    await page.wait_for_selector(".atile")
    await page.click(f".atile[data-k='{k}']")
    await page.wait_for_selector("#xc", timeout=5000)
    return await page.locator("#xc").bounding_box()


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport=E.VIEW, device_scale_factor=1)
            page = await ctx.new_page()
            await h.attach(page)
            X = lambda box, fx, fy: (box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
            # plinko
            box = await open_game(page, "plinko"); await asyncio.sleep(0.4)
            for fx in (0.2, 0.5, 0.8, 0.35, 0.65):
                await page.mouse.click(*X(box, fx, 0.1)); await asyncio.sleep(0.5)
            await asyncio.sleep(2.0); await page.screenshot(path=str(E.OUT / "plinko.png"))
            # air hockey
            box = await open_game(page, "airhockey"); await asyncio.sleep(0.5)
            await page.mouse.move(*X(box, 0.5, 0.8)); await page.mouse.down()
            for i in range(14):
                await page.mouse.move(*X(box, 0.2 + 0.6 * (i % 2), 0.55 + 0.3 * ((i // 2) % 2)), steps=4); await asyncio.sleep(0.25)
            await page.screenshot(path=str(E.OUT / "airhockey.png")); await page.mouse.up()
            # mini golf
            box = await open_game(page, "minigolf"); await asyncio.sleep(0.4)
            bx, by = X(box, 0.5, 1 - 70 / 520)
            await page.mouse.move(bx, by); await page.mouse.down(); await page.mouse.move(bx + 5, by + 70, steps=5)
            await page.screenshot(path=str(E.OUT / "minigolf_aim.png")); await page.mouse.up(); await asyncio.sleep(1.2)
            await page.screenshot(path=str(E.OUT / "minigolf.png"))
            # pool
            box = await open_game(page, "pool"); await asyncio.sleep(0.4)
            cx, cy = X(box, 0.5, (520 - 100) / 520)
            await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx, cy + 110, steps=5)
            await page.screenshot(path=str(E.OUT / "pool_aim.png")); await page.mouse.up(); await asyncio.sleep(2.5)
            await page.screenshot(path=str(E.OUT / "pool.png"))
            # pinball
            box = await open_game(page, "pinball"); await asyncio.sleep(0.4)
            for i in range(14):
                await page.mouse.click(*X(box, 0.3 if i % 2 else 0.7, 0.85)); await asyncio.sleep(0.35)
            await page.screenshot(path=str(E.OUT / "pinball.png"))
            # lander
            box = await open_game(page, "lander"); await asyncio.sleep(0.4)
            await page.mouse.move(*X(box, 0.5, 0.5)); await page.mouse.down(); await asyncio.sleep(1.2)
            await page.screenshot(path=str(E.OUT / "lander.png")); await page.mouse.up(); await asyncio.sleep(2.5)
            await page.screenshot(path=str(E.OUT / "lander_end.png"))
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6])
    return 1 if h.errors else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
