"""Catalogue of the « Offres, Points, Récompenses et Pass » domain (``catalogue.json``).

The fiches of that domain (``status: catalogue``) keep the dataset's variables
(``{PRIX_PASS_1}``, ``{CODE_USSD_POINTS}`` ...). They are filled **when the reply is
built**, from ``catalogue.json``, so prices and codes stay current without retraining.

Rule: a value that is not in the catalogue is never invented.

* a few naming variables have a neutral wording (``{NOM_APP}`` -> « officielle », so
  « l'application {NOM_APP} » reads « l'application officielle »);
* any other empty variable removes its whole line, and the reply then ends with a pointer
  to the app or customer service, in the customer's script.

:func:`numbers_not_from` is the check used by the evaluation: every standalone number of a
reply must come from a catalogue value (list numbering and Arabizi letters such as ``3``
in ``3ndi`` are not numbers).
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path

VAR_RE = re.compile(r"\{([A-Z0-9_]+)\}")
SOFT: dict[str, dict[str, str]] = {
    "NOM_APP": {"fr": "officielle", "ar": "الرسمي", "arabizi": "officielle"},
    "NOM_PROGRAMME_FIDELITE": {"fr": "Fidélité", "ar": "الوفاء", "arabizi": "Fidélité"},
}
"""Variables with a neutral wording when empty (names only: never a price, code or duration)."""
MISSING_NOTE = {
    "fr": "Pour les prix, codes et conditions à jour, consultez l'application ou le service "
    "client.",
    "ar": "باش تعرف الأثمنة والكودات والشروط المحدثة، شوف التطبيق ولا تاصل بخدمة الزبناء.",
    "arabizi": "Bach t3ref l2atmina, les codes w chorout jdad, chouf l'application wla tasel b "
    "service client.",
}
NUMBER_RE = re.compile(r"(?<![\w])\d+(?:[.,]\d+)?(?![\w])")
LIST_NUMBER_RE = re.compile(r"^\s*\d+[.)]\s", re.MULTILINE)
STEP_RE = re.compile(r"^(\s*)\d+\.(?=\s)")
OR_AFTER_DROP_RE = re.compile(r"^(\s*[-•]\s*)(?:ou|wla|ola|ولا|أو|او)\s+(\w)", re.IGNORECASE)
"""« or » opening an option line: dropped when the option before it was removed."""


def _drop_or(m: re.Match[str]) -> str:
    return m.group(1) + m.group(2).upper()


@dataclass
class FilledReply:
    """Lines of a filled reply and what was left out."""

    lines: list[str]
    missing: list[str] = field(default_factory=list)
    """Variables without a value whose line was removed."""


class Catalogue:
    """Values of the variables, keyed by name (``""`` = unknown)."""

    def __init__(self, values: Mapping[str, str] | None = None) -> None:
        self.values = {k: str(v or "").strip() for k, v in (values or {}).items()}

    @classmethod
    def load(cls, path: Path) -> Catalogue:
        return cls(json.loads(path.read_text(encoding="utf-8")) if path.exists() else {})

    def value(self, name: str, lang: str) -> str | None:
        """Value of ``name``, its neutral wording, or ``None`` (line to drop)."""
        v = self.values.get(name, "")
        if v:
            return v
        if name in SOFT:
            return SOFT[name].get(lang, SOFT[name]["fr"])
        return None

    def fill_line(self, line: str, lang: str) -> tuple[str | None, list[str]]:
        """Filled line, or ``None`` if a variable has no value."""
        missing = [n for n in VAR_RE.findall(line) if self.value(n, lang) is None]
        if missing:
            return None, missing
        return VAR_RE.sub(lambda m: self.value(m.group(1), lang) or "", line), []

    def fill(self, lines: Iterable[str], lang: str) -> FilledReply:
        """Fill every line; add the pointer to the app / customer service if a line was dropped."""
        out: list[str] = []
        missing: list[str] = []
        dropped_before = False
        for line in lines:
            filled, miss = self.fill_line(line, lang)
            missing += miss
            if filled is not None and filled.strip(" :-•"):
                if dropped_before:  # « - Ou ouvrez … » with nothing left before it
                    filled = OR_AFTER_DROP_RE.sub(_drop_or, filled, count=1)
                out.append(filled)
                dropped_before = False
            else:
                dropped_before = filled is None
        if missing:  # numbered steps renumbered after a dropped step (« 2. » must not come first)
            n = 0
            for i, line in enumerate(out):
                m = STEP_RE.match(line)
                if m:
                    n += 1
                    out[i] = f"{m.group(1)}{n}.{line[m.end() :]}"
            out.append(MISSING_NOTE.get(lang, MISSING_NOTE["fr"]))
        return FilledReply(out, sorted(set(missing)))

    def unknown_variables(self, texts: Iterable[str]) -> list[str]:
        """Variables used in ``texts`` that the catalogue does not list at all."""
        used = {n for t in texts for n in VAR_RE.findall(t)}
        return sorted(used - set(self.values))


def numbers_in(text: str) -> list[str]:
    """Standalone numbers of ``text`` (list numbering and Arabizi letters excluded)."""
    return NUMBER_RE.findall(LIST_NUMBER_RE.sub("", text))


def numbers_not_from(text: str, catalogue: Catalogue) -> list[str]:
    """Numbers of ``text`` that do not appear in any catalogue value (= invented)."""
    allowed = {n for v in catalogue.values.values() for n in NUMBER_RE.findall(v)}
    return [n for n in numbers_in(text) if n not in allowed]
