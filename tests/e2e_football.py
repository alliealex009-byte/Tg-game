"""Football through the real UI: draft -> play (attack/defend picks) -> half-time -> maybe pens; screenshots + zero JS errors."""
import asyncio
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402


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
            room = h.rm.create(me, "football", 0)
            await page.goto(f"{E.BASE}/?room={room.code}&dev=Alex")
            await page.wait_for_selector(".lobby .plist", timeout=15000)
            await h.rm.handle(room, me, {"t": "add_bot"})
            await page.click("#start")
            await page.wait_for_selector(".fb-box", timeout=15000)
            shots = {"draft": 0, "atk": 0, "def": 0, "anim": 0, "sub": 0, "pens": 0}
            async def click(sel):
                loc = page.locator(sel).first
                if await loc.count() and await loc.is_enabled():
                    await loc.click(); return True
                return False
            for step in range(900):
                await asyncio.sleep(0.2)
                if room.status != "playing":
                    break
                g = room.game
                busy = await page.evaluate("!!(HUB.S.ui && HUB.S.ui.busy)")
                if busy:
                    if not shots["anim"] and g.stage == "play":
                        await asyncio.sleep(0.9); await page.screenshot(path=str(E.OUT / "football_anim.png")); shots["anim"] = 1
                    continue
                if g.stage == "draft":
                    if await page.locator("[data-pick]").count() and g.draft_order[g.draft_i] == me:
                        if not shots["draft"]:
                            await page.screenshot(path=str(E.OUT / "football_draft.png")); shots["draft"] = 1
                        ok = [x for x in g.pool if g._can_pick(me, x)]
                        await click(f'[data-pick="{ok[0]}"]')
                elif g.stage == "play" and me in g._pending() and me not in g.picks:
                    a = g.attack
                    if a["team"] == me:
                        if await page.locator("[data-act]").count():
                            acts = await page.locator("[data-act]").count()
                            if await page.locator("[data-act].on").count() == 0: await page.locator("[data-act]").nth(step % acts).click()
                            elif await page.locator(".fb-mini.on").count() == 0: await click("[data-who]")
                            else:
                                if not shots["atk"]:
                                    await page.screenshot(path=str(E.OUT / "football_attack.png")); shots["atk"] = 1
                                await click("[data-go]")
                    else:
                        if await page.locator("[data-stance].on").count() == 0: await page.locator("[data-stance]").nth(step % 5).click()
                        else:
                            if not shots["def"]:
                                await page.screenshot(path=str(E.OUT / "football_defend.png")); shots["def"] = 1
                            await click("[data-go]")
                elif g.stage == "sub" and me not in g.picks:
                    if await page.locator("[data-keep]").count():
                        if not shots["sub"]:
                            await page.screenshot(path=str(E.OUT / "football_sub.png")); shots["sub"] = 1
                        await click("[data-out]")
                        await click("[data-sub]") or await click("[data-keep]")
                elif g.stage == "pens" and me not in g.picks:
                    if await page.locator("[data-dir]").count():
                        if not shots["pens"]:
                            await page.screenshot(path=str(E.OUT / "football_pens.png")); shots["pens"] = 1
                        await page.locator("[data-dir]").nth(step % 3).click()
            await asyncio.sleep(2.5)
            await page.screenshot(path=str(E.OUT / "football_end.png"))
            print("status", room.status, "winner", room.game.winner, "score", room.game.score, shots)
            if room.status != "finished":
                fails.append("match did not finish")
            await ctx.close(); await b.close()
    finally:
        server.terminate()
    print("JS errors:", "none" if not h.errors else h.errors[:5])
    print("FAILED:", fails or "none")
    sys.exit(1 if fails or h.errors else 0)

asyncio.run(main())
