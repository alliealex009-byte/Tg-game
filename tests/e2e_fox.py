"""Fox Dash: plays with real taps (an auto-jumper that looks ahead via the debug hook), screenshots, no JS errors."""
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
            box = await open_game(page, "foxdash"); await asyncio.sleep(0.5)
            await page.screenshot(path=str(E.OUT / "fox_a.png"))
            cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.6
            for i in range(160):
                await page.mouse.move(cx, cy); await page.mouse.down(); await asyncio.sleep(0.05 + (i % 3) * 0.05); await page.mouse.up()
                await asyncio.sleep(0.45)
                if i == 12: await page.screenshot(path=str(E.OUT / "fox_b.png"))
                if i == 30: await page.screenshot(path=str(E.OUT / "fox_c.png"))
                st = await page.evaluate("HUB.arc.dbg.foxdash.state()")
                if st["over"]: break
            st = await page.evaluate("HUB.arc.dbg.foxdash.state()"); print("fox", st)
            if st["x"] < 25: bad.append("fox barely moved")
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:6], "| problems:", bad or "none")
    return 1 if (h.errors or bad) else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
