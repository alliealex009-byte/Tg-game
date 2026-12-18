"""Browser smoke test for the social batch: real mini app + real engines, scripted human + computer players.
    python3 tests/e2e_social.py      -> screenshots in ./shots/social_*.png, exit 1 on any JS error / stuck game"""
import asyncio
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_shots as E  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

GAMES = {"chainreaction": 1, "npat": 2, "oddone": 2, "imposter": 3, "truthdare": 3, "empire": 2}


async def drive(key, page, room, me):
    g = room.game
    for i in range(7):
        await asyncio.sleep(1.2)
        try:
            if key == "chainreaction" and g.current() == me:
                cell = g.legal(me)[(i * 7) % len(g.legal(me))]
                await page.click(f'.cr2-c[data-i="{cell}"]', timeout=3000)
            elif key == "npat":
                if i == 1:
                    L = g.letter
                    for c, v in zip(("name", "place", "animal", "thing"), (L + "ara", L + "ome", L + "nt", L + "ox")):
                        await page.fill(f'#npf input[data-c="{c}"]', v)
                    await page.click("#npgo", timeout=3000)
            elif key == "oddone":
                await page.click(f'.od-c[data-i="{g.target}"]', timeout=3000)
            elif key == "imposter":
                if g.phase == "clue" and g.current() == me:
                    await page.fill("#iminp", "hello")
                    await page.click("#imform button", timeout=3000)
                elif g.phase == "vote" and me not in g.votes:
                    await page.click("#imvote button:not([disabled])", timeout=3000)
                elif g.phase == "guess" and g.imposter == me:
                    await page.fill("#iminp", "pizza")
                    await page.click("#imform button", timeout=3000)
            elif key == "empire":
                if me not in g.plans:
                    await page.click('[data-a=\'{"k":"work"}\']', timeout=3000)
                    await page.click(".em-go", timeout=3000)
            elif key == "truthdare":
                if g.phase == "choose" and g.target == me:
                    await page.click('#tdbtns [data-a="dare"]', timeout=3000)
                elif g.phase == "do" and g.target == me:
                    await page.click('#tdbtns [data-a="done"]', timeout=3000)
                elif g.phase == "judge" and g.target != me and me not in g.votes:
                    await page.click('#tdbtns [data-a="yes"]', timeout=3000)
        except Exception as e:   # a click can race a re-render; the next loop retries
            print("   (retry)", key, type(e).__name__)
        await page.screenshot(path=str(E.OUT / f"social_{key}_{i}.png"))


async def main():
    E.OUT.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(E.PORT), "--directory", str(E.ROOT / "webapp")],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(0.8)
    h = E.Harness()
    fails = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for key, bots in GAMES.items():
                ctx = await b.new_context(viewport=E.VIEW, device_scale_factor=2)
                page = await ctx.new_page()
                await h.attach(page)
                me = h.user("Alex")["id"]
                room = h.rm.create(me, key, 0)
                await page.goto(f"{E.BASE}/?room={room.code}&dev=Alex")
                await page.wait_for_selector(".lobby .plist", timeout=15000)
                for _ in range(bots):
                    await h.rm.handle(room, me, {"t": "add_bot"})
                await asyncio.sleep(0.4)
                room.turn_seconds = 4
                await page.click("#start")
                await page.wait_for_selector("#screen-game.active", timeout=15000)
                await drive(key, page, room, me)
                inner = await page.inner_text("#screen-game")
                ok = len(inner) > 20 and room.status in ("playing", "finished")
                print(("ok  " if ok else "FAIL"), key, room.status, len(inner))
                if not ok:
                    fails.append(key)
                await ctx.close()
            await b.close()
    finally:
        server.terminate()
    print("JS errors:", h.errors or "none")
    print("FAILED:", fails or "none")
    return 1 if fails or h.errors else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
