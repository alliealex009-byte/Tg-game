"""Smoke test for the arena games: lobby -> play -> auto-played rounds, screenshots, zero JS errors."""
import asyncio
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

GAMES = {"tank": 1, "race": 1, "dominoes": 1, "wordle": 1, "quest": 1, "clickrush": 1, "partydrop": 1, "chatclash": 1, "pingplay": 1, "coinpulse": 1, "squadduel": 1, "telearena": 1, "poker": 1, "yahtzee": 1, "simon": 1, "mathblitz": 1, "wyr": 1, "guessnum": 1, "emojiquiz": 1, "penalty": 1, "scribble": 1, "cricket": 1, "football": 1, "bluff": 2, "coinduel": 1, "diceduel": 1}
import os
if os.environ.get("ONLY"):
    GAMES = {k: v for k, v in GAMES.items() if k in os.environ["ONLY"].split(",")}


async def main():
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness()
    fails = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport=E.VIEW, device_scale_factor=2)
            page = await ctx.new_page()
            await h.attach(page)
            me = h.user("Alex")["id"]
            room = h.rm.create(me, "cricket", 0)
            await page.goto(f"{E.BASE}/?room={room.code}&dev=Alex")
            await page.wait_for_selector(".lobby .plist", timeout=15000)
            await h.rm.handle(room, me, {"t": "add_bot"})
            await page.click("#start")
            await page.wait_for_selector(".cx-box", timeout=15000)
            shots = {"draft": False, "over": False, "ball": False, "anim": False}
            for step in range(400):
                await asyncio.sleep(0.25)
                if room.status != "playing":
                    break
                ph = await page.evaluate("HUB.S.room && HUB.S.room.game.phase")
                busy = await page.evaluate("!!(HUB.S.ui && HUB.S.ui.busy)")
                if busy and not shots["anim"]:
                    await asyncio.sleep(0.9); await page.screenshot(path=str(E.OUT / "cricket_anim.png")); shots["anim"] = True
                if busy:
                    continue
                async def click(sel):
                    loc = page.locator(sel).first
                    if await loc.count() and await loc.is_enabled():
                        await loc.click(); return True
                    return False
                if ph == "draft" and await page.locator(".cx-pool .cx-card").count():
                    if not shots["draft"]:
                        await page.screenshot(path=str(E.OUT / "cricket_draft.png")); shots["draft"] = True
                    await click(".cx-pool .cx-card")
                elif ph == "over" and await page.locator("[data-over]").count():
                    if await page.locator(".cx-card.sel").count() == 0:
                        await click(".cx-pool .cx-card")
                    else:
                        if not shots["over"]:
                            await page.screenshot(path=str(E.OUT / "cricket_over.png")); shots["over"] = True
                        await click("[data-over]")
                elif ph == "ball":
                    if await page.locator("[data-ball]").count():
                        if await page.locator(".cx-opts.d button.on").count() == 0: await click("[data-del]")
                        elif await page.locator(".cx-opts.l button.on").count() == 0: await click("[data-line]")
                        else:
                            if not shots["ball"]:
                                await page.screenshot(path=str(E.OUT / "cricket_ball.png")); shots["ball"] = True
                            await click("[data-ball]")
                    elif await page.locator("[data-play]").count():
                        if await page.locator(".cx-opts.s button.on").count() == 0: await click("[data-shot='drive']")
                        elif await page.locator(".cx-opts.l button.on").count() == 0 and await page.locator("[data-dir]").count(): await click("[data-dir]")
                        else:
                            if not shots["ball"]:
                                await page.screenshot(path=str(E.OUT / "cricket_ball.png")); shots["ball"] = True
                            await click("[data-play]")
            await asyncio.sleep(1.5)
            await page.screenshot(path=str(E.OUT / "cricket_end.png"))
            print("status", room.status, "winner", room.game.winner, room.game.result_text, shots)
            if room.status != "finished":
                fails.append("match did not finish")
            await ctx.close(); await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:5])
    print("FAILED:", fails or "none")
    sys.exit(1 if fails or h.errors else 0)

asyncio.run(main())
