from .chainreaction import ChainReactionGame
from .empire import EmpireGame
from .imposter import ImposterGame
from .npat import NpatGame
from .oddone import OddOneGame
from .truthdare import TruthDareGame

GAMES = {"chainreaction": ChainReactionGame, "npat": NpatGame, "oddone": OddOneGame, "imposter": ImposterGame, "truthdare": TruthDareGame, "empire": EmpireGame}
INFO = {
    "chainreaction": {"title": "Chain Reaction", "emoji": "💥", "min": 2, "max": 4, "shuffle": True, "cmd": "playchainreaction", "cat": "Board", "new": True, "turn": 20},
    "npat": {"title": "Name Place Animal Thing", "emoji": "✍️", "min": 2, "max": 8, "shuffle": True, "cmd": "playnpat", "cat": "Party", "new": True, "turn": 60},
    "oddone": {"title": "Odd One Out", "emoji": "🔍", "min": 2, "max": 8, "shuffle": True, "cmd": "playoddone", "cat": "Brain", "new": True, "turn": 12},
    "imposter": {"title": "Word Imposter", "emoji": "🕵️", "min": 3, "max": 8, "shuffle": True, "cmd": "playimposter", "cat": "Party", "new": True, "turn": 25},
    "truthdare": {"title": "Truth or Dare Spin", "emoji": "🍾", "min": 2, "max": 10, "shuffle": True, "cmd": "playtruthdare", "cat": "Party", "new": True, "turn": 45},
    "empire": {"title": "Empire Wars", "emoji": "💼", "min": 2, "max": 6, "shuffle": True, "cmd": "playempire", "cat": "Casino", "new": True, "turn": 35},
}
