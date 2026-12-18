"""Word Imposter: everybody except ONE player sees a secret word; the imposter only knows the category.
Each player gives a one-word clue, then everyone votes. Caught imposters get one shot at guessing the word.
3 rounds, 3-8 players."""
from __future__ import annotations

import random
import re

from .base import BaseGame, GameError

ROUNDS = 3
CLUE_SECONDS = 25
VOTE_SECONDS = 35
GUESS_SECONDS = 25

# category -> {word: [clues a computer player may give]}
WORDS = {
    "Food": {"Pizza": ["cheese", "slice", "italian", "oven"], "Biryani": ["rice", "spicy", "hyderabad", "dum"], "Burger": ["bun", "patty", "fastfood", "fries"],
             "Ice cream": ["cold", "cone", "scoop", "summer"], "Samosa": ["crispy", "triangle", "chutney", "snack"], "Chocolate": ["sweet", "cocoa", "bar", "melts"]},
    "Animals": {"Elephant": ["trunk", "big", "ivory", "grey"], "Penguin": ["ice", "waddle", "antarctica", "tuxedo"], "Tiger": ["stripes", "jungle", "roar", "orange"],
                "Monkey": ["banana", "climb", "tail", "mischief"], "Dolphin": ["ocean", "smart", "jump", "fin"], "Camel": ["desert", "hump", "sand", "thirst"]},
    "Places": {"Beach": ["sand", "waves", "sunscreen", "shells"], "Airport": ["flight", "gate", "luggage", "runway"], "School": ["bell", "teacher", "class", "homework"],
               "Hospital": ["doctor", "ward", "nurse", "white"], "Cinema": ["popcorn", "screen", "tickets", "dark"], "Mountain": ["peak", "climb", "snow", "high"]},
    "Things": {"Umbrella": ["rain", "handle", "open", "wet"], "Mirror": ["reflection", "glass", "face", "bathroom"], "Phone": ["screen", "call", "charger", "scroll"],
               "Clock": ["ticking", "hands", "time", "wall"], "Bicycle": ["pedals", "wheels", "ride", "balance"], "Candle": ["wax", "flame", "birthday", "wick"]},
    "Sports": {"Cricket": ["bat", "wicket", "six", "pitch"], "Football": ["goal", "kick", "pitch", "referee"], "Badminton": ["shuttle", "racket", "net", "smash"],
               "Chess": ["king", "board", "checkmate", "pawn"], "Swimming": ["pool", "lanes", "goggles", "stroke"], "Kabaddi": ["raid", "breath", "tackle", "mat"]},
    "Movies & Fun": {"Bollywood": ["dance", "songs", "mumbai", "drama"], "Superhero": ["cape", "powers", "mask", "villain"], "Magic": ["trick", "wand", "rabbit", "hat"],
                     "Birthday": ["cake", "candles", "gifts", "balloons"], "Wedding": ["groom", "rings", "dance", "feast"], "Festival": ["lights", "sweets", "crowd", "colours"]},
}
GENERIC = ["nice", "common", "popular", "classic", "everyday", "famous", "useful", "fun"]


def norm(s) -> str:
    return re.sub(r"[^a-z0-9]", "", str(s or "").lower())


class ImposterGame(BaseGame):
    name = "imposter"
    min_players = 3
    max_players = 8

    def __init__(self, players, rng=None):
        if not 3 <= len(players) <= 8:
            raise ValueError("Word Imposter needs 3-8 players")
        self.rng = rng or random.SystemRandom()
        self.players = list(players)
        self.score = {u: 0 for u in self.players}
        self.round = 0
        self.phase_id = 0
        self.seq = 0
        self.last_round = None
        self.winner = None
        self.winners = None
        self.finished = False
        self.draw = False
        self.imp_order = self.rng.sample(self.players, len(self.players))
        self._start_round()

    # ------------------------------------------------------------ timing
    @property
    def phase_seconds(self):
        return {"clue": CLUE_SECONDS, "vote": VOTE_SECONDS, "guess": GUESS_SECONDS}.get(self.phase, CLUE_SECONDS)

    def _tick(self):
        self.phase_id += 1

    # ------------------------------------------------------------ rounds
    def _start_round(self, advance=True):
        if advance:
            self.round += 1
        cands = [u for u in self.imp_order if u in self.players]
        self.imposter = cands[(self.round - 1) % len(cands)]
        self.category = self.rng.choice(list(WORDS))
        self.word = self.rng.choice(list(WORDS[self.category]))
        self.phase = "clue"
        self.order = self.rng.sample(self.players, len(self.players))
        self.clues = []                 # [{"uid", "text"}]
        self.votes = {}
        self.caught = None
        self.guess_text = None
        self._tick()
        self._skip_bots_ahead()

    def _skip_bots_ahead(self):
        pass                            # bots act through auto_play on their own scheduler tick

    def current(self):
        if self.finished:
            return None
        if self.phase == "clue":
            return self.order[len(self.clues)]
        if self.phase == "vote":
            p = [u for u in self.players if u not in self.votes]
            return ([u for u in p if u > 0] or p or [None])[0]
        return self.imposter if self.phase == "guess" else None

    # ------------------------------------------------------------ actions
    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The game is over")
        if uid not in self.players:
            raise GameError("You are not in this game")
        t = msg.get("t")
        if t == "clue" and self.phase == "clue":
            if uid != self.current():
                raise GameError("Not your turn to give a clue")
            text = str(msg.get("text", "")).strip()
            if not re.fullmatch(r"[^\W\d_]{2,20}", text, re.UNICODE):
                raise GameError("Give ONE word (letters only)")
            if uid != self.imposter and norm(text) == norm(self.word):
                raise GameError("You can't say the secret word!")
            try:
                from .. import safety
                if safety.is_bad(text):
                    raise GameError("Pick a different word")
            except ImportError:       # pragma: no cover
                pass
            self._add_clue(uid, text)
        elif t == "vote" and self.phase == "vote":
            tgt = msg.get("target")
            if uid in self.votes:
                raise GameError("Already voted")
            if tgt not in self.players or tgt == uid:
                raise GameError("Vote for another player")
            self.votes[uid] = tgt
            self._maybe_tally()
        elif t == "guess" and self.phase == "guess":
            if uid != self.imposter:
                raise GameError("Only the imposter guesses")
            self._finish_guess(str(msg.get("text", "")))
        else:
            raise GameError("Not allowed right now")

    def _add_clue(self, uid, text):
        self.clues.append({"uid": uid, "text": text})
        self._tick()
        if len(self.clues) >= len(self.order):
            self.phase = "vote"
            self._tick()
            self._bots_vote()
            self._maybe_tally()

    def _bots_vote(self):
        for u in self.players:
            if u < 0 and u not in self.votes:
                self.votes[u] = self.rng.choice([x for x in self.players if x != u])

    def _maybe_tally(self):
        if self.phase != "vote" or any(u not in self.votes for u in self.players):
            return
        count = {}
        for t in self.votes.values():
            count[t] = count.get(t, 0) + 1
        top = max(count.values())
        leaders = [u for u, n in count.items() if n == top]
        self.caught = leaders[0] == self.imposter if len(leaders) == 1 else False
        if self.caught:
            self.phase = "guess"
            self._tick()
        else:
            self._end_round(True)       # not caught: the imposter got away with it

    def _finish_guess(self, text):
        self.guess_text = text.strip()[:30]
        right = norm(text) == norm(self.word)
        self._end_round(right)

    def _end_round(self, imposter_won):
        gain = {u: 0 for u in self.players}
        if imposter_won:
            gain[self.imposter] = 3 if self.caught else 4
        else:
            for u in self.players:
                if u != self.imposter:
                    gain[u] = 2 + (1 if self.votes.get(u) == self.imposter else 0)
        for u, v in gain.items():
            self.score[u] += v
        self.seq += 1
        self.last_round = {"seq": self.seq, "round": self.round, "imposter": self.imposter, "word": self.word, "category": self.category,
                           "votes": dict(self.votes), "caught": bool(self.caught), "guess": self.guess_text, "imposter_won": imposter_won,
                           "gain": gain, "clues": list(self.clues)}
        if self.round >= ROUNDS:
            self.finished = True
            top = max(self.score.values())
            lead = [u for u in self.players if self.score[u] == top]
            if len(lead) == 1:
                self.winner = lead[0]
            else:
                self.draw = True
            self.phase = "over"
            return
        self._start_round()

    def auto_play(self):
        if self.finished:
            return
        if self.phase == "clue":
            u = self.current()
            if u < 0:
                if u == self.imposter:
                    pool = [c for w in WORDS[self.category].values() for c in w] + GENERIC
                else:
                    pool = [c for c in WORDS[self.category][self.word] if c not in {x["text"] for x in self.clues}] or GENERIC
                self._add_clue(u, self.rng.choice(pool))
            else:
                self._add_clue(u, "…")             # timed out
        elif self.phase == "vote":
            self._bots_vote()
            for u in self.players:                  # humans who never voted abstain
                self.votes.setdefault(u, 0)
            self._maybe_tally_abstain()
        elif self.phase == "guess":
            bot = self.imposter < 0
            self._finish_guess(self.word if bot and self.rng.random() < 0.3 else "")

    def _maybe_tally_abstain(self):
        count = {}
        for t in self.votes.values():
            if t:
                count[t] = count.get(t, 0) + 1
        leaders = [u for u, n in count.items() if n == max(count.values())] if count else []
        self.caught = len(leaders) == 1 and leaders[0] == self.imposter
        if self.caught:
            self.phase = "guess"
            self._tick()
        else:
            self._end_round(True)       # not caught: the imposter got away with it

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        self.players.remove(uid)
        self.score.pop(uid, None)
        if len(self.players) < 3 or all(u < 0 for u in self.players):
            self.finished = True
            self.phase = "over"
            self.winner = max(self.players, key=lambda u: self.score[u]) if self.players else None
            return
        self._start_round(advance=False)         # roles are void: redo this round

    # ------------------------------------------------------------ views
    def _base(self):
        reveal = self.last_round
        return {"kind": "imposter", "round": self.round, "rounds": ROUNDS, "phase": self.phase, "category": self.category,
                "order": list(self.order), "clues": list(self.clues), "turn": self.current(),
                "players": [{"uid": u, "score": self.score[u], "voted": u in self.votes} for u in self.players],
                "last_round": reveal, "winner": self.winner, "draw": self.draw}

    def public_state(self):
        return self._base()

    def view(self, uid):
        st = self._base()
        if uid == self.imposter:
            st["me"] = {"role": "imposter", "word": None}
        elif uid in self.players:
            st["me"] = {"role": "crew", "word": self.word}
        if self.phase == "guess":
            st["caught"] = self.imposter      # everyone learns who was caught; the guess phase starts
        return st
