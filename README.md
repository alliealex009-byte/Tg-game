# GAMELY - Telegram Game Hub Bot (28 games)

Owner: AAKASH (@Advik_prakashh) · Community: @thebotcore

| Game | Players | Command | Category |
|---|---|---|---|
| 🎲 Ludo | 2-4 | `/playludo [bet]` | Classic |
| 🐍 Snakes & Ladders | 2-4 | `/playsnake [bet]` | Classic |
| 🎯 Carrom | 2-2 | `/playcarrom [bet]` | Classic |
| 🔴 Connect Four | 2-2 | `/playc4 [bet]` | Classic |
| ❌ Tic-Tac-Toe | 2-2 | `/playttt [bet]` | Classic |
| ✊ Rock Paper Scissors | 2-2 | `/playrps [bet]` | Classic |
| 🧠 Memory Match | 2-2 | `/playmemory [bet]` | Classic |
| ♟️ Chess | 2-2 | `/playchess [bet]` | Board |
| 🔵 Checkers | 2-2 | `/playcheckers [bet]` | Board |
| ⚫ Reversi | 2-2 | `/playreversi [bet]` | Board |
| ⭕ Gomoku | 2-2 | `/playgomoku [bet]` | Board |
| ❎ Ultimate Tic-Tac-Toe | 2-2 | `/playuttt [bet]` | Board |
| 🚢 Battleship | 2-2 | `/playbattleship [bet]` | Board |
| 🟥 UNO | 2-6 | `/playuno [bet]` | Cards |
| 🎱 Crazy Eights | 2-5 | `/playcrazy8 [bet]` | Cards |
| 🐟 Go Fish | 2-4 | `/playgofish [bet]` | Cards |
| 🂡 Blackjack | 2-5 | `/playblackjack [bet]` | Casino |
| 🃏 Teen Patti | 2-6 | `/playteenpatti [bet]` | Casino |
| 🐷 Pig | 2-4 | `/playpig [bet]` | Casino |
| 🎲 Liar's Dice | 2-5 | `/playliar [bet]` | Casino |
| 🎱 Bingo | 2-6 | `/playbingo [bet]` | Party |
| 🪵 Nim | 2-2 | `/playnim [bet]` | Brain |
| 🥜 Mancala | 2-2 | `/playmancala [bet]` | Brain |
| 🔲 Dots & Boxes | 2-2 | `/playdots [bet]` | Brain |
| 🕵️ Mafia | 4-10 | `/playmafia [bet]` | Party |
| 🔤 Hangman | 2-6 | `/playhangman [bet]` | Party |
| 🎯 Mastermind | 2-2 | `/playmastermind [bet]` | Brain |
| ❓ Trivia Quiz | 2-6 | `/playtrivia [bet]` | Brain |

Bot features: banner welcome with sister-bot and owner credit, DM menu (games by category, profile, daily streak bonus, leaderboard,
invite and earn up to 700 coins per friend, help), owner panel `/panel` (stats, broadcast to users/groups/all, ban/unban, coins,
verification switch), join-request verification (captcha in DM, approve on pass, decline after 3 fails; groups use `/verify on|off`),
welcome message when added to a group. Put your Telegram id in `ADMIN_IDS` to unlock the owner panel.

All games share: lobby with room code and share button, host start, computer players (free games), entry bets,
turn timers, AFK handling, rematch, chat and sound. `/games` lists them in the bot.
- **Coins**: starting balance, daily bonus, entry bets with a house fee, leaderboard, admin commands
- **Security**: all game logic runs on the server, and Telegram `initData` is verified, so players can't cheat or impersonate anyone

```
Telegram chat --/playludo--> bot --"Join" button--> mini app (webapp/)
                                                        |  WebSocket (wss)
                                                        v
                      Caddy (HTTPS) --> FastAPI server (app/) --> SQLite (data/ludo.db)
```

## What you need

| Item | Notes |
|---|---|
| A VPS | Ubuntu 22.04/24.04, 1 GB RAM is enough. Open ports 22, 80, 443 |
| A domain | Telegram mini apps require HTTPS. A free subdomain (DuckDNS, etc.) works |
| A bot token | From @BotFather |

## Setup

### 1. Domain
Create a DNS **A record** `game.yourdomain.com` pointing to the VPS IP address. Wait a few minutes.

### 2. Bot (in @BotFather)
1. `/newbot`, then copy the token.
2. Optional but recommended, for links like `t.me/YourBot/play?startapp=CODE`: `/newapp`, choose your bot, set the **Web App URL** to `https://game.yourdomain.com`, and set the short name to `play`.
3. `/setcommands` is not needed, because the bot registers its own commands.
4. For groups: `/setjoingroups` -> Enable.

### 3. Put the code on the VPS
From your phone (Termux) or anywhere:
```bash
ssh root@YOUR_VPS_IP
git clone https://github.com/YOU/YOUR_REPO.git game && cd game      # or: scp the zip and unzip it
bash scripts/setup_vps.sh        # installs Docker, opens the firewall, creates .env
nano .env                        # fill in BOT_TOKEN, DOMAIN, WEBAPP_URL, APP_SHORT_NAME, ADMIN_IDS
bash scripts/setup_vps.sh        # run again: builds and starts everything
docker compose logs -f game      # look for "Bot @YourBot started"
```
Caddy fetches the HTTPS certificate automatically on first start.

### 4. Play
Add the bot to a group and send `/playludo` (or `/playludo 100` for a 100-coin bet). Tap **Join**, then the host taps **START GAME**. In the lobby, the host can add computer players to fill empty seats in free games.

## Commands
`/start` `/playludo [bet]` `/playttt [bet]` `/balance` `/daily` `/top` `/help`
Admin (IDs in `ADMIN_IDS`): `/addcoins <user_id> <amount>`, `/stats`

## Updating
```bash
cd game && git pull && docker compose up -d --build
```
Players in a running game are disconnected for a few seconds and reconnect automatically, but rooms live in memory, so unfinished games are lost on restart. Update when it's quiet.

## Backups
Everything is in `data/ludo.db`:
```bash
cp data/ludo.db backup-$(date +%F).db
```

## Adding another game
1. Copy `app/games/tictactoe.py`, and implement `current`, `handle`, `auto_play`, `remove_player` and `public_state`.
2. Register it in `app/games/__init__.py` (both `GAMES` and `GAME_INFO`, including its `cmd`).
3. Add a `build` and `apply` renderer in `webapp/games.js` and register it with `HUB.UI.<game_type> = {build, apply}`.

The `/playX` bot command, lobby, bets, payouts, timers, AFK, bots, chat and rematch all work automatically.

## Also included (v2.1)
- **Arcade** (solo, pays coins, server-validated, daily cap 6000): Break Bricks, TapVerse (tap to earn + upgrades), QuickDrop, GridPop, PocketFarm (idle farm)
- **Spectators**: anyone who opens a room that is full or running watches it live (👁 count, "Take a seat" in the lobby)
- **Emoji reactions** floating over the game, ❓ how-to-play for every game (also ⓘ on the home cards), invite message presets
- **Owner panel**: `/panel` in the bot and 👑 Owner in the mini app (stats, broadcast, give coins, ban). Send `/id` to the bot and put the number in `ADMIN_IDS`
- **Host transfer**: if the host is offline for 70 s in a lobby, another connected player becomes host
- Smooth 3D dice tumble, centred and smoother UNO/card layout

## MongoDB (optional)
Set `MONGO_URI` (and optionally `MONGO_DB`) in `.env`, for example a free MongoDB Atlas cluster:
`MONGO_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
SQLite stays the fast working store; every few seconds changed users, coins, matches, chats and settings are mirrored into MongoDB, and on start-up an empty
local database is restored from MongoDB. So the data survives hosts with temporary disks (Railway, Render...). If MongoDB is unreachable the bot keeps running on SQLite.
Atlas: allow your server's IP under Network Access.

## Not finished yet
Quiet background ambience plays only in a few games (calm drone in chess, checkers, gomoku, reversi, mancala, dominoes, word duel, ultimate tic-tac-toe; wind in Tank Duel; engine hum in Car Racing; dark pad in Quest, TeleArena, Mafia). Ludo and Carrom have none. It follows the 🔊 button and stops when the app is hidden.

New arcade games (solo, pay coins, server-validated): ByteBlock, TileDash, NeonSlice, MintTap, TurboCoin.
Idle/pet games that keep growing while you are away (progress saved on the server, daily arcade cap applies): IdleSprout, PixelPaws, TinyWorld, MiniRealm.

**v3.3 - groups, links, curated lineup.** The home screen and bot menus now show a focused set of classics (Ludo, UNO, Carrom, Chess, Snakes & Ladders, Checkers, Connect Four, Tic-Tac-Toe, Dominoes, Battleship, Dots & Boxes, Hangman, Bingo, Teen Patti, Mafia, Scribble, Trivia, Tank Duel, Car Racing, Memory, Crazy Eights). Every other game still works through its `/play...` command; set `SHOW_ALL_GAMES=1` to list them all again. Groups: `/play` opens a game picker, `/rooms` lists open lobbies, `/addgroup` and the "Add me to a Group" button open Telegram's add-to-group dialog with admin rights pre-selected; group and admin command menus are registered separately. Chess has arc-lift moves, capture bursts, castling, check shake and checkmate topple; UNO has new card faces, a fanned hand and opponent card fans; Scribble computer players now guess (wrong guesses first) and never draw.

**v3.9:** six new arcade classics (Snake, Flappy Wing, Galaxy Shooter, Stack Tower, Road Rush, Whack-a-Mole - 20 arcade games now). Groups: `/arcade` buttons carry the group id, scores played from a group count on that group's board (`/arcadetop`), membership is verified with Telegram before a score is recorded. Friendlier 'run too short' message.

**v3.8:** FIXED the group bug that made every command in a group answer "Something went wrong" (the chat-tracking middleware read `chat.type.value`, but aiogram's `Chat.type` is a plain string). New `/arcade` command so group members can launch the arcade games (group buttons deep-link to the bot, which opens the game). The reaction tray now closes after a pick, on tapping anywhere else, and after 6 s, and its emoji animate. To switch to another bot (e.g. @Gplayzbot) just put its token in `BOT_TOKEN`, restart, then in BotFather for that bot: `/newapp` (short name `play`, Web App URL = your `WEBAPP_URL`), `/setjoingroups` > Enable, `/setinline` not needed.

**v3.7 new games:** 🏏 Hand Cricket (`/playcricket`, the 90s school-bench classic: pick 1-6 at the same time, same number = OUT; fist-shake reveal, stump-flying wickets, 4/6 call-outs, crowd, confetti) and 🃏 Bluff / Cheat (`/playbluff`, 3-6 players: claim cards face-down, call BLUFF, flip reveal and verdict).

**Join links / Play button:** `t.me/<bot>/play?startapp=CODE` only works if a Mini App named `play` exists in BotFather: `/newapp` > pick the bot > Web App URL = your `WEBAPP_URL` > short name `play`. The bot probes this at start-up (`APP_LINKS=auto`); when the app is missing it logs a warning and uses in-chat Join buttons (private chats) and `t.me/<bot>?start=join_CODE` links (groups), which always work. Also in BotFather: `/setjoingroups` > Enable so the bot can be added to groups.

New in the previous version (50 games): Scribble (`/playscribble`, draw & guess with a live shared canvas, 2-8 players). The WebSocket flood guard was raised (40 → 120 messages / 5 s) so fast tapping in ClickRush no longer disconnects players. Before that (49 games): Would You Rather (`/playwyr`), Guess the Number (`/playguess`), EmojiQuiz (`/playemoji`), Penalty Shootout (`/playpenalty`). The mini app now reconnects as soon as you come back to it after the phone slept. Before that: Poker Showdown (`/playpoker`), Yahtzee (`/playyahtzee`), Simon Duel (`/playsimon`), MathBlitz (`/playmath`). Invite links now survive server restarts (rooms are remembered for 24 h) and bots in timed games (ChatClash, PingPlay, MathBlitz) act on time. Earlier: Tank Duel (`/playtank`), Car Racing (`/playrace`), Dominoes (`/playdominoes`), Word Duel (`/playword`), Adventure Quest (`/playquest`), ClickRush (`/playclick`), PartyDrop (`/playdrop`), ChatClash (`/playchat`), PingPlay (`/playping`), CoinPulse (`/playcoin`), SquadDuel (`/playsquad`), TeleArena (`/playtele`).

## Tests
```bash
python3 -m unittest discover -s tests     # engines (all 7 games), wallet/payouts, auth, room flow
node tests/board.test.js                  # board geometry matches the engine
python3 tests/e2e_party.py                # Mafia, Hangman, Mastermind, Trivia smoke test
python3 tests/e2e_v21.py                  # arcade, owner panel, spectators, reactions
python3 tests/e2e_shots.py [game ...]     # needs `playwright`: plays every game in a real headless browser, saves screenshots
```
`e2e_shots.py` runs the real room manager and engines against the real mini app without Telegram or FastAPI, which makes it a good
smoke test after any change to the frontend.
For a quick look in a browser without Telegram, set `DEV_MODE=1` and open `https://your-domain/?dev=anyname&room=CODE`. **Turn it off again for production**, because with it on anyone can log in as any user.

## Limits and notes
- **Run one server process.** Rooms are in memory (this is fine for hundreds of players on a small VPS). Scaling out needs Redis.
- **Coins are virtual.** Don't add cash deposits or withdrawals unless you've checked the law where you and your players live. Real-money games are restricted or banned in many places, including parts of India, and Telegram's rules also restrict gambling in bots.
- The bot uses polling, so it needs no webhook setup.

## Troubleshooting
| Problem | Fix |
|---|---|
| Mini app shows "Please open this game from Telegram" | Open it from the bot's button, not a browser |
| Blank page or certificate error | DNS not pointing to the VPS yet, or ports 80/443 closed. Check `docker compose logs caddy` |
| Bot silent | Wrong `BOT_TOKEN`. Check `docker compose logs game` |
| "Session expired, reopen the app" | Close and reopen the mini app |
| Bot ignores `/play@Bot` in a group | 1) `docker compose logs -f bot` then send the command: you should see `group command '/play@...'`. Nothing logged = Telegram is not delivering (the bot isn't in that group, or **a second copy of the bot with the same token is running** and stealing updates - stop every other deployment/Termux/Railway instance). 2) Send `/ping@Bot` - it answers with chat type and the bot's role. 3) Make sure you deployed the latest zip and restarted (`docker compose up -d --build`). |
| Join button does nothing in a group | Set `APP_SHORT_NAME`, or users must have started the bot once |

## v4.0
- 4 new original arcade games inspired by classic browser doodles (Cricket Blitz, Pony Rush, Pani Puri Rush, Memo Flip) - own art/code, nothing copied from Google.
- Betting duels: Coin Flip Duel (`/playflip 100`) and Dice Duel (`/playdice 100`), server-side flips/rolls.
- Per-game cover images (`assets/covers/<key>.png`, regenerate with `python3 tools/make_covers.py`) and per-game commands for every arcade game (`/snake`, `/memoflip`, ...), DM and group.
- Group status line: when someone starts an arcade game from a group, the bot posts "X is playing <game>..." and edits it to the score afterwards (Bot API has no real "playing" chat action).
- Owner coin commands: `/give id|@user amount` (or reply), `/giveall amount`, `/givegroup amount` (members the bot has seen in that group).
- Credits (owner AAKASH, community @thebotcore, "add me to your group") in arcade/game cover captions.

## v4.1
- New arcade games: Rail Runner, Bubble Shooter, Block Drop, Hoop Shot; Cricket Blitz rebuilt as a top-down stadium (aim into fielder gaps + timing, catches, fours, sixes); Pony Rush, Pani Puri Rush and Memo Flip redrawn.
- Home screen has a highlighted Arcade hero strip; the Arcade menu is a gradient tile grid with NEW badges.
- Computer players now use Indian names (about half girls) with cartoon DPs (`webapp/avatars`, regenerate with `tools/make_avatars.py`).
- Owner panel/broadcast: shows reachable vs unreachable users (broadcast can only DM people who pressed Start). `/resetdm` re-marks everyone reachable. Only genuine "chat not found" errors flag a user as unreachable now.

## v4.2
- Welcome cards: when someone joins a group the bot posts a generated image (profile photo, full name, @username, Telegram id, member number) - `app/welcome.py`; admins toggle with `/welcome on|off`.
- "Live now" screen (home + Owner panel): who is online, matches you can watch (spectate), and one-tap challenge with a DM invite (`/api/live`, `/api/challenge`).


## v4.4 – Cricket & Football (2-player)
- **Cricket**: draft 5 world stars, ball-by-ball secret duels (delivery+line vs shot+side), field settings, powerplay, TV scoreboard + stadium animation, scorecard.
- **Football**: draft 1 GK + 5 outfield stars, two halves of tactical attacks (move + who does it vs stance + who to mark), fouls/cards/corners/counters, half-time sub, penalty shootout, animated pitch, goal celebration, spectator view.
- Player names are plain-text labels with approximate own ratings (no photos/logos).
- Still to do: Scribble group-photo updates, upgrades to Tank/Car Racing/Dominoes/Bluff/Coin/Dice duel.

- **DM welcome (v4.5)**: /start in private chat sends a personal gradient card (own photo, first name, full name/@username, daily quote, coins/games chips); falls back to the plain banner on any error.

- **Safety (v4.6)**: `app/safety.py` filters explicit/drug names, usernames, group titles (word list with leetspeak) and skin-dominated profile photos from welcome cards, DM card and stored display names. Best-effort: no ML image model is bundled.

- v4.7: welcome cards (group + DM) no longer use profile photos at all; they show a gradient initial avatar. Name/username/title filter stays.

## v4.8 – group play
- **Scribble in groups**: started from a group, the bot posts the live drawing as a photo, edits it as the artist draws, reveals the word each turn and posts the final result (`app/scribble_feed.py`).
- **Play inside the chat** (`/gamehub`): Telegram-native Game window over the chat. One-time setup: BotFather → `/newgame` → pick the bot, title, description, photo, short name (e.g. `gamehub`), then set `GAME_SHORT_NAME=gamehub` in `.env` and restart. The bot mints a signed 6-hour login token for whoever taps Play (Games get no initData); `/gamehub` is also in the group command menu.
- **Coin Flip / Dice Duel** rebuilt: 3D flipping coin with shadow/halo, real pip dice tumble, round pips, lock indicators, result history.

## v5.0 – more games, UNO fix, invite links
- **UNO fix**: the hand fan was double-overlapping and pushed to the right edge (two stacked negative margins). It is now a centred, readable fan that scrolls safely when there are many cards (`webapp/g_cards.css`).
- **55 multiplayer games listed** (was 25): every built engine is now shown, featured classics first. Football was built earlier but hidden; it is listed now, with a new **Sports** category. Set `CURATED_GAMES=1` to go back to the short list. All counts in the bot text follow `len(LISTED)`.
- **6 new physics arcade games** (`webapp/arcade9.js`, shared core `PH9` with circle/segment/flipper collisions, numerically tested in `tests/phys9.test.js`): Plinko Drop, Air Hockey (vs CPU), Mini Golf (5 holes, spinners), Pocket Pool (aim guide + combos), Neon Pinball (rotating flippers, bumpers, targets), Lunar Lander. Arcade total is now 36.
- Earlier this cycle: **Slingshot Siege** (own rigid-body engine `phys2d.js`) and **Hill Cycle**. Covers added for all of them (`python3 tools/make_covers.py`).
- **Invite links**: every room card now shows an invite link and an **Invite friends** button (Telegram share sheet). With the Mini App set up (`/newapp`, short name `play`) the link is `https://t.me/Gplayzbot/play?startapp=<ROOM>`; without it, `https://t.me/Gplayzbot?start=join_<ROOM>`. Your general link to give friends: `https://t.me/Gplayzbot` (or `/invite` for the referral link that pays coins).
- Not tested on a real phone / Telegram: the physics games were run in headless Chromium with simulated pointer input only.

## v5.1 – polish pass: Tank Duel, Car Racing, Dominoes
New `webapp/g_polish.js` + `g_polish.css` replace the old SVG/DOM clients (same server engines, same protocol, so rules are unchanged):
- **Tank Duel**: canvas battlefield (sky, parallax mountains, drifting clouds that follow the wind, smooth grassy terrain), **drag to aim** (angle + power from your finger) with ±1 fine-tune buttons, a dotted preview of the first third of your shot plus a ghost of your last one, projectile with smoke trail, muzzle flash and recoil, explosion with debris, shockwave and screen shake, **craters that visibly morph the terrain**, HP bars, damage / MISS popups, wrecks that smoke when destroyed.
- **Car Racing**: wide canvas track with crowd, scrolling lane markings, drawn cars with motion blur, nitro flames, per-car 4-segment heat gauge, oil slicks that spin the car out and leave skid marks, bump shake and sparks, round banner, bigger gear buttons.
- **Dominoes**: the chain is now a wrapped serpentine on a felt table (it no longer clips off-screen), ivory tiles with shaded pips, drop-in animation for the newest tile and **LEFT / RIGHT badges showing the open numbers**.
- Tests: `tests/e2e_polish.py` plays all three with real pointer input and asserts the drag-aimed shot (45 deg / 94) reaches the engine unchanged.
- Run the arena e2e for a few games only with `ONLY=tank,race,dominoes python3 tests/e2e_arena.py` (it defaults to all 25 and is slow).

## v5.2 – Hit arcade + progression
- **Neon Runner** (3D-style endless runner: lanes, jump, slide, coins, rising speed) and **Fruit Slash** (swipe to slice, combos, bombs, 3 lives) in `webapp/arcade10.js`.
- **Progression** (`app/progress.py`): XP and level (`level = floor(sqrt(xp/100))+1`), ranks, **3 daily missions** per player (coins + XP, claim once), **weekly XP top 10**. XP comes from validated arcade claims and finished multiplayer matches (`db.on_match` hook). New endpoints: `POST /api/missions`, `POST /api/missions/claim`. Home screen shows the level bar, missions and weekly ranking (`webapp/progress.js`).
- Migration is automatic (`users.xp`, tables `mission_prog`, `xp_week`). Just redeploy: `sudo docker compose up -d --build`.
- Not done yet: Match-3 with levels, Highway Racer, and live real-time versus modes for the new arcade games.

## v5.3 – Gem Match + Highway Racer (portrait)
- **Gem Match** (`webapp/arcade11.js`): match-3 with levels (progress and stars saved in the browser), moves limit, rising targets, 4-match striped gems, 5-match colour bombs, cascades, hints and auto-shuffle.
- **Highway Racer**: pseudo-3D road with curves that push the car outward, traffic, close-call bonuses, nitro (tap when the bar is full), checkpoints that add time.
- Both are portrait 340x520 canvases that scale to the phone width. Tests: `tests/e2e_arcade11.py`.

## v5.4 – Arcade Showdown (real-time multiplayer)
- 4 new multiplayer games, 2-6 players each, in category **Action**: **Runner Showdown**, **Slash Showdown**, **Gem Showdown**, **Highway Showdown** (`/playshowrun`, `/playshowslash`, `/playshowgems`, `/playshowhwy`).
- Everyone plays the same arcade game at the same time on their own phone. Live scores of all players show in the room; the highest final score wins the pot. Works with friends via the invite link, or with a bot opponent.
- Server-authoritative (`app/games/showdown.py`): scores are capped by each arcade game's max points per second, only the first finished run counts, and rooms end after 200 s using the last live score. Showdown runs do not pay solo arcade coins (the pot is the prize).
- Client: `webapp/g_showdown.js` opens the real arcade game inside the room via `HUB.arc.showdown` hooks. Tests: `tests/test_showdown.py`, `tests/e2e_showdown.py`.

## v5.5 – Fox Dash + challenge links
- **Fox Dash** (`webapp/arcade12.js`): side-scrolling platformer with an original fox hero. One-touch controls (auto-run, tap to jump, hold for higher), stomp slimes, coins, gaps, spikes, flags that end each level (faster every level), 3 hearts, endless generated levels. Plus **Fox Showdown** for 2-6 players.
- Slingshot-style physics game already exists as **Slingshot Siege**.
- After every arcade run: personal best banner and a **Challenge a friend** share button (deep link `startapp=arc_<game>`, now also works for games with digits like runner3d / match3).

## v5.6 – Sling Squad (polished slingshot game)
- `webapp/arcade13.js`: new slingshot-physics game on the existing physics engine, with all-new original art: four squad heroes (Pom smash, Zip split, Bolt turbo, Boom blast) with changing faces, and robot enemies with glowing eyes, dents and sparks.
- 12 levels on a level map with 1-3 stars (stars for heroes left over), progress saved on the device, hand-picked fort seeds that are checked to stand still before the first shot.
- Polish: hit-stop slow-motion on kills, squash and stretch, sling band snap-back, heroes hopping onto the sling, material debris (splinters, stone chips, ice shards), shockwave rings, star/gear bursts, parallax hills, rotating sun, animated result screen.
- Tap COLLECT on the map to bank coins (server-validated like other arcade games). Tests: `tests/e2e_slingsquad.py`.

## v5.7 – 4 more arcade games, 4 more Showdowns, total game count
- New arcade games (`webapp/arcade14.js`): **Sky Hopper** (vertical bouncer with springs, moving and crumbling platforms), **Zigzag Dash** (tap to turn on a 3D-style path), **Archery Master** (drag-to-aim with wind, 10 arrows), **Color Gate** (match the ring colour). All have a Showdown multiplayer version (`/playshowsky`, `/playshowzig`, `/playshowarch`, `/playshowcolor`).
- The home screen, the welcome message and `/games` now show the **total number of games**, split into arcade and multiplayer.
- Arcade games now capture the pointer, so a drag that ends outside the canvas still registers the release.


## v5.8 - cleanup + social games
- **Removed 30 games** nobody played (Reversi, Gomoku, Battleship, Ultimate TTT, Crazy Eights, Go Fish, Blackjack, Pig, Liar's Dice, Bingo, Nim, Mancala, Dots & Boxes, Hangman, Boxing, Car Racing, Dominoes, CoinPulse, SquadDuel, TeleArena, Poker, Yahtzee, Simon, Guess the Number, EmojiQuiz, Penalty, Bluff, Coin Flip, Dice Duel, Football). They are listed in `REMOVED` in `app/games/__init__.py`; the old engine files stay on disk but are not registered.
- **Commands**: every game is now `/<game>` (`/ludo`, `/uno`, `/chess`, `/carrom` ...). `/game` opens the picker (old `/play` and `/playludo` still work as hidden aliases).
- **Welcome**: the generated welcome card is gone (it was slow). The owner sets one welcome (text or photo + caption, placeholders `{name} {mention} {id} {group}`) from **/owner -> Welcome message**. It is used for /start in DM and for new group members; if none is set, groups get nothing.
- **5 new multiplayer games**: Chain Reaction, Name Place Animal Thing, Odd One Out, Word Imposter, Truth or Dare Spin (`tests/test_social.py`, `tests/e2e_social.py`).

## v5.9 - graphics pass
New `webapp/g_polish2.css` (CSS only) upgrades Tic-Tac-Toe, Rock-Paper-Scissors, Memory, Mastermind, Wordle, Chain Reaction, Click Rush, Ping Play, Math Blitz, Would You Rather and Pass the Bomb.


## v5.11
- New game **Empire Wars** (`/empire`, 2-6 players): bet, work, buy shops/guards/guns, invest (bank/stocks/crypto), rob and kill; richest after 10 rounds wins.
- Home screen: Daily missions collapse/expand on tap (remembered); the Arcade strip auto-scrolls in a loop (pauses on touch, respects reduced motion).
- Community is `t.me/thebotcore`.
