"""Training-time noise for the retraining run (typing errors, arabizi spelling variants).

The published model loses 8.45 points of intent F1 on messages with typing errors
(``docs/qualite.md``): the synthetic training set is written cleanly. This module adds
noisy copies of training messages, drawn again at every epoch.

It is written independently of :mod:`darijacare.quality.robustness`, which *measures*
robustness on the test set, so that the run does not learn the exact noise the test uses:

* Latin neighbours come from a **QWERTY** layout (the test uses AZERTY);
* arabizi words may lose a vowel (``chargit`` → ``chrgit``), a spelling the test never makes;
* Arabic words may lose or double a letter; the test swaps confusable letters.

Similar noise still helps the test, so the robustness gain must be confirmed on messages
written by people (the « gold » set).

Labels never change: a typing error does not change what the customer asks for.
"""

from __future__ import annotations

import random
import re

PROTECTED_RE = re.compile(r"X{3,}|<[A-Z]+>|\d{4,}")
"""Masked placeholders (``<TEL>``, ``06XXXXXXXX``) and long numbers are never changed."""
LETTER_RE = re.compile(r"[^\W\d_]")
ARABIC_RE = re.compile(r"[ء-ي]")
LATIN_VOWELS = "aeiouy"

QWERTY_ROWS = ("qwertyuiop", "asdfghjkl", "zxcvbnm")


def _qwerty_neighbours() -> dict[str, str]:
    """Letters next to each letter on a QWERTY keyboard (same row only)."""
    out: dict[str, str] = {}
    for row in QWERTY_ROWS:
        for i, ch in enumerate(row):
            out[ch] = (row[i - 1] if i > 0 else "") + (row[i + 1] if i < len(row) - 1 else "")
    return out


QWERTY_NEIGHBOURS = _qwerty_neighbours()


def eligible(word: str) -> bool:
    """A word that may receive an error: three characters or more, letters, no placeholder."""
    return len(word) >= 3 and bool(LETTER_RE.search(word)) and not PROTECTED_RE.search(word)


def noisy_word(word: str, rng: random.Random) -> str:
    """One typing error or spelling variant in ``word``."""
    i = rng.randrange(len(word))
    if ARABIC_RE.search(word):
        op = rng.choice(("transpose", "drop", "repeat"))
    else:
        op = rng.choice(("transpose", "drop", "repeat", "qwerty", "drop_vowel"))
    if op == "transpose" and i < len(word) - 1 and word[i] != word[i + 1]:
        return word[:i] + word[i + 1] + word[i] + word[i + 2 :]
    if op == "repeat":
        return word[:i] + word[i] + word[i:]
    if op == "qwerty":
        near = QWERTY_NEIGHBOURS.get(word[i].lower())
        if near:
            return word[:i] + rng.choice(near) + word[i + 1 :]
    if op == "drop_vowel":
        vowels = [j for j, ch in enumerate(word[1:], start=1) if ch.lower() in LATIN_VOWELS]
        if vowels:
            j = rng.choice(vowels)
            return word[:j] + word[j + 1 :]
    return word[:i] + word[i + 1 :]  # drop (also the fallback of every other operation)


def add_noise(text: str, rng: random.Random, word_rate: float) -> str:
    """Errors in about ``word_rate`` of the eligible words, at least one when there is any."""
    words = text.split(" ")
    candidates = [i for i, w in enumerate(words) if eligible(w)]
    if not candidates:
        return text
    chosen = [i for i in candidates if rng.random() < word_rate] or [rng.choice(candidates)]
    for i in chosen:
        words[i] = noisy_word(words[i], rng)
    return " ".join(words)
