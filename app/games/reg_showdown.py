from .showdown import make

_DEFS = [
    ("showrunner", "runner3d", "🏃", "Runner Showdown", "playshowrun"),
    ("showslash", "fruitslash", "🍉", "Slash Showdown", "playshowslash"),
    ("showgems", "match3", "💎", "Gem Showdown", "playshowgems"),
    ("showhighway", "highway", "🏎", "Highway Showdown", "playshowhwy"),
    ("showfox", "foxdash", "🦊", "Fox Showdown", "playshowfox"),
    ("showsky", "skyhop", "🪂", "Sky Hopper Showdown", "playshowsky"),
    ("showzig", "zigzag", "⚡", "Zigzag Showdown", "playshowzig"),
    ("showarch", "archery", "🏹", "Archery Showdown", "playshowarch"),
    ("showcolor", "colorgate", "🎨", "Color Gate Showdown", "playshowcolor"),
]
GAMES = {k: make(k, arc) for k, arc, *_ in _DEFS}
INFO = {k: {"title": t, "emoji": e, "min": 2, "max": 6, "shuffle": True, "cmd": c, "cat": "Action", "new": True, "turn": 200}
        for k, _a, e, t, c in _DEFS}
