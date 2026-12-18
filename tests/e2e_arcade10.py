"""Neon Runner + Fruit Slash in a real browser with real pointer input; screenshots; zero JS errors."""
import asyncio, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa
from playwright.async_api import async_playwright  # noqa
from e2e_arcade9 import open_game  # noqa


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport=E.VIEW, device_scale_factor=1)
            page = await ctx.new_page(); await h.attach(page)
            X = lambda box, fx, fy: (box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
            box = await open_game(page, "runner3d"); await asyncio.sleep(0.6)
            await page.screenshot(path=str(E.OUT / "runner_a.png"))
            for i, (dx, dy) in enumerate([(-90, 0), (0, -90), (90, 0), (0, 90), (-90, 0), (90, 0)]):
                sx, sy = X(box, 0.5, 0.6)
                await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + dx, sy + dy, steps=4); await page.mouse.up()
                await asyncio.sleep(0.5)
            await page.screenshot(path=str(E.OUT / "runner_b.png"))
            await asyncio.sleep(5); await page.screenshot(path=str(E.OUT / "runner_end.png"))
            box = await open_game(page, "fruitslash"); await asyncio.sleep(1.0)
            for i in range(10):
                sx, sy = X(box, 0.1, 0.3 + 0.05 * (i % 5))
                await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + box["width"] * 0.8, sy + 90, steps=8)
                if i == 5: await page.screenshot(path=str(E.OUT / "fruit_a.png"))
                await page.mouse.up(); await asyncio.sleep(0.4)
            await page.screenshot(path=str(E.OUT / "fruit_b.png"))
            await asyncio.sleep(8); await page.screenshot(path=str(E.OUT / "fruit_end.png"))
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6])
    return 1 if h.errors else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
