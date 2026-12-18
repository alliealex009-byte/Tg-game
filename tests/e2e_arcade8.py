"""Slingshot Siege + Hill Cycle in a real browser: launches shots / pedals, screenshots, zero JS errors."""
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
            box = await open_game(page, "siege")
            await asyncio.sleep(1.0)
            await page.screenshot(path=str(E.OUT / "siege_0.png"))
            sx, sy = box["x"] + box["width"] * (3.2 / 17), box["y"] + box["height"] * 0.8 - (12 - 9.4) * box["width"] / 17
            for i in range(3):
                await page.mouse.move(sx, sy); await page.mouse.down()
                await page.mouse.move(sx - 17 - i * 3, sy + 12 + i * 2, steps=6)
                if i == 0:
                    await page.screenshot(path=str(E.OUT / "siege_aim.png"))
                await page.mouse.up()
                await asyncio.sleep(0.7)
                await page.mouse.click(sx + 80, sy)             # tap = ability
                await asyncio.sleep(0.5)
                if i == 1:
                    await page.screenshot(path=str(E.OUT / "siege_fly.png"))
                await asyncio.sleep(5)
            await page.screenshot(path=str(E.OUT / "siege_end.png"))
            box = await open_game(page, "hillcycle")
            await asyncio.sleep(0.6)
            await page.screenshot(path=str(E.OUT / "cycle_0.png"))
            await page.mouse.move(box["x"] + box["width"] * 0.8, box["y"] + box["height"] * 0.6); await page.mouse.down()
            for i in range(5):
                await asyncio.sleep(1.4)
                await page.screenshot(path=str(E.OUT / f"cycle_{i + 1}.png"))
            await page.mouse.up()
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6])
    return 1 if h.errors else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
