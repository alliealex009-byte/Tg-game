"""Sky Hopper, Zigzag Dash, Archery Master, Color Gate: real pointer input, screenshots, no JS errors."""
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
            page = await (await b.new_context(viewport=E.VIEW, device_scale_factor=1)).new_page(); await h.attach(page)
            # Sky Hopper: drag around
            box = await open_game(page, "skyhop"); await asyncio.sleep(0.4)
            cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.7
            await page.mouse.move(cx, cy); await page.mouse.down()
            for i in range(30):
                await page.mouse.move(cx + 90 * (1 if (i // 5) % 2 else -1), cy, steps=3); await asyncio.sleep(0.12)
                if i == 20: await page.screenshot(path=str(E.OUT / "skyhop_a.png"))
            await page.mouse.up()
            # Zigzag: tap on a rhythm
            box = await open_game(page, "zigzag"); await asyncio.sleep(0.4)
            for i in range(14):
                await page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); await asyncio.sleep(0.45)
                if i == 6: await page.screenshot(path=str(E.OUT / "zigzag_a.png"))
            # Archery: three shots
            box = await open_game(page, "archery"); await asyncio.sleep(0.4)
            k = box["width"] / 340
            for i in range(3):
                x0, y0 = box["x"] + 54 * k, box["y"] + 390 * k
                await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 - 94 * k, y0 + 40 * k, steps=5)
                if i == 0: await page.screenshot(path=str(E.OUT / "archery_aim.png"))
                await page.mouse.up(); await asyncio.sleep(1.8)
            await page.screenshot(path=str(E.OUT / "archery_b.png"))
            # Color gate: tap bounces
            box = await open_game(page, "colorgate"); await asyncio.sleep(0.4)
            for i in range(10):
                await page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); await asyncio.sleep(0.35)
                if i == 6: await page.screenshot(path=str(E.OUT / "colorgate_a.png"))
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6])
    return 1 if h.errors else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
