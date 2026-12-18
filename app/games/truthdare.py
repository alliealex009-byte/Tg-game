"""Truth or Dare Spin: the bottle picks a player, they choose Truth or Dare, do it, and everyone else judges.
Clean, friendly cards. Done & approved = +3, skipped = -1. 2-10 players."""
from __future__ import annotations

import random

from .base import BaseGame, GameError

CHOOSE_SECONDS = 15
DO_SECONDS = 45
JUDGE_SECONDS = 15

TRUTHS = [
    "What is the funniest thing that ever happened to you at school?", "What is your most embarrassing nickname?", "Which song do you secretly love but never admit?",
    "What is the silliest thing you are afraid of?", "What was your worst haircut ever?", "Which movie always makes you cry?",
    "What is the weirdest food combination you enjoy?", "Who in this group would you trust with your phone password for 5 minutes?",
    "What is the most useless thing you own?", "What was the last lie you told?", "If you could swap lives with anyone for a day, who would it be?",
    "What is the longest you have gone without a shower on a trip?", "What is your biggest 'I wish I could undo that' moment?", "Which app do you waste the most time on?",
    "What was your first impression of the person who joined last?", "What is the strangest dream you remember?", "What talent do you wish you had?",
    "What is the nicest thing someone has done for you?", "What is your most-used emoji and why?", "What is a habit of yours that annoys others?",
    "Which celebrity do you get compared to?", "What was your childhood dream job?", "What is the worst gift you ever received?",
    "What is the most childish thing you still do?", "What is the last thing you searched on your phone? (clean answers only!)",
    "What would you do with a million rupees in 24 hours?", "Which subject did you hate the most at school?", "What is one thing you are proud of this year?",
    "What is your go-to karaoke song?", "Which person here makes you laugh the most?",
]
DARES = [
    "Send a voice note singing the chorus of any song to the group chat.", "Do your best impression of a famous person for the group.",
    "Talk in an accent of your choice for the next 3 rounds.", "Send the 6th photo in your gallery (if it's safe for everyone!).",
    "Change your Telegram status to 'I love potatoes' for 10 minutes.", "Say the alphabet backwards as fast as you can in a voice note.",
    "Write a two-line poem about the player on your left and post it in the chat.", "Do 10 jumping jacks and send proof in a voice note (panting counts).",
    "Describe your day only using emojis in the group chat.", "Send a voice note laughing like a villain.",
    "Speak only in questions for your next 3 messages.", "Make an animal sound of the group's choice in a voice note.",
    "Send a selfie with your silliest face.", "Tell a joke - if nobody laughs you get another dare.",
    "Narrate what you're doing right now like a sports commentator (voice note).", "Type a message using only your nose / elbow.",
    "Say 'Mera naam Pappu hai' dramatically in a voice note.", "Show the last emoji you used and act it out.",
    "Spell your full name backwards in the chat.", "Compliment every player in this game with one line.",
    "Sing 'Happy Birthday' as an opera singer (voice note).", "Draw something with your finger on paper and let the group guess it.",
    "Send a message to the group in rhyme.", "Balance something on your head for 10 seconds and send a photo.",
    "Do your best dance move for 10 seconds (video optional).", "Say a tongue twister three times fast in a voice note.",
    "Give a 15-second motivational speech about your favourite snack.", "Text 'You are awesome' to a friend and show the group.",
    "Do a dramatic movie-trailer voice reading the last message in this chat.", "Hold the plank for 20 seconds and report back.",
]


class TruthDareGame(BaseGame):
    name = "truthdare"
    min_players = 2
    max_players = 10

    def __init__(self, players, rng=None):
        if not 2 <= len(players) <= 10:
            raise ValueError("Truth or Dare needs 2-10 players")
        self.rng = rng or random.SystemRandom()
        self.players = list(players)
        n = len(self.players)
        self.turns_total = max(n, min(2 * n, 12))
        self.turns = {u: 0 for u in self.players}
        self.score = {u: 0 for u in self.players}
        self.done_turns = 0
        self.phase_id = 0
        self.seq = 0
        self.last_turn = None
        self.winner = None
        self.winners = None
        self.finished = False
        self.draw = False
        self.last_target = None
        self.used = set()
        self.phase = "choose"
        self._spin()

    @property
    def phase_seconds(self):
        return {"choose": CHOOSE_SECONDS, "do": DO_SECONDS, "judge": JUDGE_SECONDS}.get(self.phase, CHOOSE_SECONDS)

    def _tick(self):
        self.phase_id += 1

    def _spin(self):
        least = min(self.turns[u] for u in self.players)
        pool = [u for u in self.players if self.turns[u] == least and u != self.last_target] or [u for u in self.players if self.turns[u] == least]
        self.target = self.rng.choice(pool)
        self.last_target = self.target
        self.phase = "choose"
        self.kind = None
        self.card = None
        self.votes = {}
        self._tick()

    def current(self):
        if self.finished:
            return None
        if self.phase in ("choose", "do"):
            return self.target
        p = [u for u in self.players if u != self.target and u not in self.votes]
        return ([u for u in p if u > 0] or p or [None])[0]

    def _draw(self, kind):
        bank = TRUTHS if kind == "truth" else DARES
        fresh = [c for c in bank if c not in self.used] or bank
        c = self.rng.choice(fresh)
        self.used.add(c)
        return c

    def handle(self, uid, msg):
        if self.finished:
            raise GameError("The game is over")
        if uid not in self.players:
            raise GameError("You are not in this game")
        t = msg.get("t")
        if t == "choose" and self.phase == "choose":
            if uid != self.target:
                raise GameError("It's not your turn")
            if msg.get("kind") not in ("truth", "dare"):
                raise GameError("Pick truth or dare")
            self._choose(msg["kind"])
        elif t == "done" and self.phase == "do":
            if uid != self.target:
                raise GameError("It's not your turn")
            self.phase = "judge"
            self.votes = {}
            self._tick()
            self._bots_judge()
            self._maybe_close()
        elif t == "skip" and self.phase == "do":
            if uid != self.target:
                raise GameError("It's not your turn")
            self._finish_turn(skipped=True)
        elif t == "judge" and self.phase == "judge":
            if uid == self.target:
                raise GameError("You can't judge yourself")
            if uid in self.votes:
                raise GameError("Already voted")
            if msg.get("ok") not in (True, False):
                raise GameError("Vote 👍 or 👎")
            self.votes[uid] = bool(msg["ok"])
            self._maybe_close()
        else:
            raise GameError("Not allowed right now")

    def _choose(self, kind):
        self.kind = kind
        self.card = self._draw(kind)
        self.phase = "do"
        self._tick()

    def _bots_judge(self):
        for u in self.players:
            if u < 0 and u != self.target and u not in self.votes:
                self.votes[u] = self.rng.random() < 0.8

    def _maybe_close(self):
        if self.phase == "judge" and all(u in self.votes for u in self.players if u != self.target):
            self._finish_turn()

    def _finish_turn(self, skipped=False):
        yes = sum(1 for v in self.votes.values() if v)
        no = len(self.votes) - yes
        approved = (not skipped) and yes >= no
        gain = -1 if skipped else (3 if approved else 0)
        self.score[self.target] += gain
        self.turns[self.target] += 1
        self.done_turns += 1
        self.seq += 1
        self.last_turn = {"seq": self.seq, "uid": self.target, "kind": self.kind, "card": self.card, "skipped": skipped,
                          "approved": approved, "yes": yes, "no": no, "gain": gain}
        if self.done_turns >= self.turns_total:
            self.finished = True
            self.phase = "over"
            top = max(self.score.values())
            lead = [u for u in self.players if self.score[u] == top]
            if len(lead) == 1:
                self.winner = lead[0]
            else:
                self.draw = True
            return
        self._spin()

    def auto_play(self):
        if self.finished:
            return
        if self.phase == "choose":
            self._choose(self.rng.choice(["truth", "dare"]))
        elif self.phase == "do":
            if self.target < 0:
                self.handle(self.target, {"t": "done"})
            else:
                self._finish_turn(skipped=True)        # ran out of time
        elif self.phase == "judge":
            self._bots_judge()
            for u in self.players:
                if u != self.target:
                    self.votes.setdefault(u, True)     # nobody objected
            self._maybe_close()

    def remove_player(self, uid):
        if uid not in self.players or self.finished:
            return
        was_target = uid == self.target
        self.players.remove(uid)
        self.turns.pop(uid, None)
        self.score.pop(uid, None)
        self.votes.pop(uid, None)
        if len(self.players) < 2 or all(u < 0 for u in self.players):
            self.finished = True
            self.phase = "over"
            self.winner = max(self.players, key=lambda u: self.score[u]) if self.players else None
            return
        if was_target:
            self._spin()
        else:
            self._maybe_close()

    def public_state(self):
        return {"kind": "truthdare", "phase": self.phase, "target": self.target, "card_kind": self.kind, "card": self.card,
                "turn": self.current(), "done_turns": self.done_turns, "turns_total": self.turns_total,
                "players": [{"uid": u, "score": self.score[u], "turns": self.turns[u], "voted": u in self.votes} for u in self.players],
                "last_turn": self.last_turn, "winner": self.winner, "draw": self.draw}
