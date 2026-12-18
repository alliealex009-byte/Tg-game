"""Name · Place · Animal · Thing: the classic school-bench word game. A random letter is drawn, everyone writes one
answer per category starting with it. Unique valid answer = 10 pts, shared = 5 pts. 5 rounds, 2-8 players."""
from __future__ import annotations

import random
import re

from .base import BaseGame, GameError

CATS = [("name", "👤 Name"), ("place", "📍 Place"), ("animal", "🐾 Animal"), ("thing", "📦 Thing")]
ROUNDS = 5
PHASE_SECONDS = 60
MAX_LEN = 24

# Words computer players can answer with. Letters without an entry are never drawn.
BANK = {
    "A": ("Aarav Aman Anya Arjun", "Agra Assam Austria Amritsar", "Ant Antelope Alpaca Ape", "Apple Axe Anchor Alarm"),
    "B": ("Bhavya Ben Bella Bobby", "Bangalore Brazil Bhopal Bali", "Bear Bat Buffalo Bee", "Book Ball Bucket Bottle"),
    "C": ("Chirag Chloe Charlie Chetan", "Chennai China Canada Cairo", "Cat Camel Cow Cheetah", "Chair Clock Camera Cup"),
    "D": ("Dev Diya Daniel Disha", "Delhi Dubai Denmark Dehradun", "Dog Deer Duck Dolphin", "Door Drum Diary Doll"),
    "G": ("Gauri Gopal George Gia", "Goa Germany Greece Gujarat", "Goat Giraffe Gorilla Goose", "Guitar Glass Globe Gate"),
    "H": ("Harsh Hina Henry Hari", "Hyderabad Haryana Havana Hawaii", "Horse Hen Hippo Hawk", "Hat Hammer Helmet House"),
    "J": ("Jay Jiya John Jaya", "Jaipur Japan Jammu Jordan", "Jaguar Jackal Jellyfish Jay", "Jar Jacket Jug Jeans"),
    "K": ("Kabir Kavya Karan Kiara", "Kerala Kolkata Kenya Kashmir", "Kangaroo Koala Kite Kingfisher", "Key Kettle Knife Kite"),
    "L": ("Lakshya Lara Liam Leela", "London Lucknow Lahore Lisbon", "Lion Leopard Llama Lizard", "Lamp Lock Ladder Laptop"),
    "M": ("Meera Mohit Maya Max", "Mumbai Mexico Madrid Manali", "Monkey Mouse Moose Mule", "Mirror Mug Mobile Mat"),
    "N": ("Neha Nikhil Nora Nitin", "Nagpur Nepal Norway Nairobi", "Newt Nightingale Narwhal Nilgai", "Needle Notebook Nest Necklace"),
    "P": ("Priya Pranav Peter Pooja", "Paris Pune Patna Peru", "Parrot Panda Peacock Pig", "Pen Pillow Plate Phone"),
    "R": ("Riya Rahul Rohan Rosy", "Rome Russia Rajasthan Raipur", "Rabbit Rat Rhino Raccoon", "Radio Ring Rope Remote"),
    "S": ("Sara Sameer Sia Sam", "Surat Spain Shimla Sydney", "Snake Sheep Sparrow Squirrel", "Spoon Shoe Soap Sofa"),
    "T": ("Tara Tanmay Tina Tom", "Tokyo Turkey Thailand Tirupati", "Tiger Turtle Toad Tortoise", "Table Towel Torch Teapot"),
}
LETTERS = sorted(BANK)


def norm(text) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def valid_answer(text: str, letter: str) -> bool:
    t = norm(text)
    if not 2 <= len(t) <= MAX_LEN or not t[0].upper() == letter:
        return False
    if not re.fullmatch(r"[^\W\d_]+(?:[ '\-.][^\W\d_]+)*\.?", t, re.UNICODE):
        return False
    try:
        from .. import safety   # explicit/drug related words never score
        if safety.is_bad(t):
            return False
    except Exception:           # pragma: no cover - safety is optional for pure engine use
        pass
    return True


class NpatGame(BaseGame):
    name = "npat"
    min_players = 2
    max_players = 8
    phase_seconds = PHASE_SECONDS

    def __init__(self, players, rng=None):
        if not 2 <= len(players) <= 8:
            raise ValueError("Name Place Animal Thing needs 2-8 players")
        self.rng = rng or random.SystemRandom()
        self.players = list(players)
        self.score = {u: 0 for u in self.players}
        self.letters = self.rng.sample(LETTERS, ROUNDS)
        self.round = 0
        self.phase_id = 0
        self.seq = 0
        self.last_round = None
        self.winner = None
        self.winners = None
        self.finished = False
        self.draw = False
        self._start_round()

    # ------------------------------------------------------------ rounds
    @property
    def letter(self):
        return self.letters[min(self.round, ROUNDS - 1)]

    def _start_round(self):
        self.phase_id += 1
        self.drafts = {}
        self.done = set()
        for u in self.players:
            if u < 0:
                self.drafts[u] = self._bot_answers(u)
                self.done.add(u)
        self._maybe_end()

    def _bot_answers(self, uid):
        row = BANK[self.letter]
        out = {}
        for k, (cat, _) in enumerate(CATS):
            if self.rng.random() < 0.85:
                out[cat] = self.rng.choice(row[k].split())
            else:
                out[cat] = ""
        return out

    def _pending(self):
        return [u for u in self.players if u not in self.done]

    def current(self):
        if self.finished:
            return None
        p = self._pending()
        return ([u for u in p if u > 0] or p or [None])[0]

    def _maybe_end(self):
        if not self.finished and not self._pending():
            self._resolve()

    def _clean(self, raw):
        out = {}
        raw = raw if isinstance(raw, dict) else {}
        for cat, _ in CATS:
            out[cat] = norm(raw.get(cat, ""))[:MAX_LEN]
        return out

    def _resolve(self):
        rows, tally = {}, {c: {} for c, _ in CATS}
        for u in self.players:
            ans = self._clean(self.drafts.get(u, {}))
            ok = {c: valid_answer(ans[c], self.letter) for c, _ in CATS}
            rows[u] = (ans, ok)
            for c, _ in CATS:
                if ok[c]:
                    key = ans[c].lower().rstrip(".")
                    tally[c][key] = tally[c].get(key, 0) + 1
        result = []
        for u in self.players:
            ans, ok = rows[u]
            pts, per = 0, {}
            for c, _ in CATS:
                if not ok[c]:
                    per[c] = {"a": ans[c], "p": 0, "ok": False}
                    continue
                n = tally[c][ans[c].lower().rstrip(".")]
                p = 10 if n == 1 else 5
                pts += p
                per[c] = {"a": ans[c], "p": p, "ok": True, "dup": n > 1}
            self.score[u] += pts
            result.append({"uid": u, "pts": pts, "cats": per})
        self.round += 1
        self.seq += 1
        self.last_round = {"seq": self.seq, "round": self.round, "letter": self.letters[self.round - 1], "rows": result}
        if self.round >= ROUNDS:
            self.finished = True
            top = max(self.score.values())
            lead = [u for u in self.players if self.score[u] == top]
            if len(lead) == 1:
                self.winner = lead[0]
            else:
                self.draw = True
            return
        self._start_round()

    # ------------------------------------------------------------ actions
    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The game is over")
        if uid not in self.players:
            raise GameError("You are not in this game")
        t = msg.get("t")
        if t == "draft":
            if uid not in self.done:
                self.drafts[uid] = self._clean(msg.get("answers"))
            return
        if t != "submit":
            raise GameError("Unknown action")
        if uid in self.done:
            raise GameError("Already submitted")
        self.drafts[uid] = self._clean(msg.get("answers"))
        self.done.add(uid)
        self._maybe_end()

    def auto_play(self):
        if self.finished:
            return
        self.done.update(self.players)
        self._resolve()

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        self.players.remove(uid)
        self.score.pop(uid, None)
        self.drafts.pop(uid, None)
        self.done.discard(uid)
        if len(self.players) < 2 or all(u < 0 for u in self.players):
            self.finished = True
            self.winner = self.players[0] if self.players else None
            return
        self._maybe_end()

    def public_state(self):
        return {"kind": "npat", "round": min(self.round + 1, ROUNDS), "rounds": ROUNDS, "letter": self.letter,
                "cats": [[c, label] for c, label in CATS],
                "players": [{"uid": u, "score": self.score[u], "done": u in self.done} for u in self.players],
                "turn": self.current(), "last_round": self.last_round, "winner": self.winner, "draw": self.draw}
