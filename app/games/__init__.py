"""Game registry. To add a game: write an engine (see tictactoe.py), register it here,
add a renderer in webapp/games.js, and a /play command in app/bot.py."""
from .carrom import CarromGame
from .connect4 import ConnectFourGame
from .ludo import LudoGame
from .memory import MemoryGame
from .rps import RPSGame
from .snakes import SnakesGame
from .tictactoe import TicTacToeGame

GAMES = {
    "ludo": LudoGame,
    "snakes": SnakesGame,
    "carrom": CarromGame,
    "connect4": ConnectFourGame,
    "tictactoe": TicTacToeGame,
    "rps": RPSGame,
    "memory": MemoryGame,
}

# shuffle: randomise who goes first / which colour you get
GAME_INFO = {
    "ludo": {"title": "Ludo", "emoji": "🎲", "min": 2, "max": 4, "shuffle": False, "cmd": "playludo"},
    "snakes": {"title": "Snakes & Ladders", "emoji": "🐍", "min": 2, "max": 4, "shuffle": True, "cmd": "playsnake"},
    "carrom": {"title": "Carrom", "emoji": "🎯", "min": 2, "max": 2, "shuffle": True, "cmd": "playcarrom"},
    "connect4": {"title": "Connect Four", "emoji": "🔴", "min": 2, "max": 2, "shuffle": True, "cmd": "playc4"},
    "tictactoe": {"title": "Tic-Tac-Toe", "emoji": "❌", "min": 2, "max": 2, "shuffle": True, "cmd": "playttt"},
    "rps": {"title": "Rock Paper Scissors", "emoji": "✊", "min": 2, "max": 2, "shuffle": True, "cmd": "playrps"},
    "memory": {"title": "Memory Match", "emoji": "🧠", "min": 2, "max": 2, "shuffle": True, "cmd": "playmemory"},
}


# Extra games live in reg_<group>.py files, each exposing GAMES and INFO dicts.
import importlib  # noqa: E402

import os  # noqa: E402

_WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "webapp")
for _grp in ("boards", "cards", "dice", "party", "action", "arena", "arena2", "arena3", "sport", "sport2", "showdown", "social"):
    # a group is only offered once its mini-app renderer exists (stub files are < 500 bytes)
    _js = os.path.join(_WEB, f"g_{_grp}.js")
    if not os.path.exists(_js) or os.path.getsize(_js) < 500:
        continue
    try:
        _m = importlib.import_module(f".reg_{_grp}", __name__)
    except ModuleNotFoundError as _e:  # group not written yet
        if _e.name and _e.name.endswith(f"reg_{_grp}"):
            continue
        raise
    GAMES.update(_m.GAMES)
    GAME_INFO.update(_m.INFO)

# Retired games: engines may still exist on disk, but they are not registered, listed or playable.
REMOVED = {
    "reversi", "gomoku", "uttt", "battleship", "crazy8", "gofish", "blackjack", "pig", "liarsdice", "bingo", "nim", "mancala",
    "dots", "hangman", "boxing", "race", "dominoes", "coinpulse", "squadduel", "telearena", "poker", "yahtzee", "simon",
    "guessnum", "emojiquiz", "penalty", "bluff", "coinduel", "diceduel", "football",
}
for _k in REMOVED:
    GAMES.pop(_k, None)
    GAME_INFO.pop(_k, None)

# categories for the home screen / bot menu: Board, Cards, Party, Casino, Brain, Classic
for _k in ("ludo", "snakes", "carrom", "connect4", "tictactoe", "rps", "memory"):
    GAME_INFO[_k].setdefault("cat", "Classic")

# Curated lineup: the classics people actually play. Everything else keeps working (engines, /play commands,
# tests) but is hidden from menus unless SHOW_ALL_GAMES=1.
FEATURED = [
    "ludo", "uno", "carrom", "chess", "snakes", "checkers", "connect4", "tictactoe", "teenpatti", "mafia", "scribble", "trivia", "tank",
    "memory", "cricket", "empire", "chainreaction", "npat", "imposter", "truthdare", "oddone",
]
# Every built game is listed (featured ones first). Set CURATED_GAMES=1 to show only the FEATURED classics again.
_rest = [k for k in GAME_INFO if k not in FEATURED]
LISTED = {k: GAME_INFO[k] for k in (FEATURED if os.environ.get("CURATED_GAMES", "").strip().lower() in ("1", "true", "yes") else FEATURED + _rest) if k in GAME_INFO}


# Play commands are simply the game key: /ludo, /uno, /chess ... (the old /playludo style still works as a hidden alias).
_ALIAS = {"tictactoe": "ttt"}  # extra short names
for _k, _i in GAME_INFO.items():
    _i["legacy_cmd"] = _i.get("legacy_cmd") or _i["cmd"]
    _i["cmd"] = _k
