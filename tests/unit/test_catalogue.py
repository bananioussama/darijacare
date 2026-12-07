"""Catalogue of the Offres / Points / Pass domain: filling, never inventing a value."""

from __future__ import annotations

from darijacare.decision.policy import Action, Decision
from darijacare.rag.catalogue import MISSING_NOTE, Catalogue, numbers_in, numbers_not_from
from darijacare.rag.kb import load_kb
from darijacare.rag.respond import Responder
from tests.conftest import REPO_ROOT

LINES = [
    "Je n'ai pas accès à votre compte :",
    "- Composez {CODE_USSD_POINTS}",
    "- Ou ouvrez l'application {NOM_APP}.",
]


def test_filled_values_are_used() -> None:
    cat = Catalogue({"CODE_USSD_POINTS": "*111#", "NOM_APP": "MonApp"})
    out = cat.fill(LINES, "fr")
    assert out.lines[1] == "- Composez *111#" and "MonApp" in out.lines[2]
    assert out.missing == [] and MISSING_NOTE["fr"] not in out.lines


def test_empty_value_drops_the_line_and_points_to_the_app() -> None:
    out = Catalogue({"CODE_USSD_POINTS": "", "NOM_APP": ""}).fill(LINES, "fr")
    assert not any("{" in ln or "Composez" in ln for ln in out.lines)
    assert out.lines[1] == "- Ouvrez l'application officielle."  # « Ou » left with option 1
    assert out.lines[-1] == MISSING_NOTE["fr"] and out.missing == ["CODE_USSD_POINTS"]


def test_or_is_kept_when_the_previous_option_is_kept() -> None:
    out = Catalogue({"CODE_USSD_POINTS": "*1#"}).fill(LINES, "fr")
    assert out.lines[2].startswith("- Ou ouvrez")
    ar = Catalogue({}).fill(["- دير {CODE_USSD_CONSO}", "- ولا دخل للتطبيق {NOM_APP}"], "ar")
    assert ar.lines[0] == "- دخل للتطبيق الرسمي"


def test_steps_are_renumbered_after_a_dropped_step() -> None:
    steps = [
        "Pour échanger :",
        "1. Composez {CODE_USSD_POINTS}.",
        "2. Choisissez.",
        "3. Confirmez.",
    ]
    out = Catalogue({}).fill(steps, "fr")
    assert out.lines[1:3] == ["1. Choisissez.", "2. Confirmez."]


def test_unknown_variable_is_never_shown() -> None:
    out = Catalogue({}).fill(["Prix : {PRIX_INCONNU} DH"], "ar")
    assert out.lines == [MISSING_NOTE["ar"]]


def test_numbers_ignore_list_numbering_and_arabizi_letters() -> None:
    text = "1. Dir {X}\n2. t9der tchouf 3la 4G\nPrix : 20 DH"
    assert numbers_in(text) == ["20"]
    assert numbers_not_from(text, Catalogue({"PRIX": "20"})) == []
    assert numbers_not_from(text, Catalogue({})) == ["20"]


def test_catalogue_fiche_reply_has_no_invented_number() -> None:
    fiches = load_kb(REPO_ROOT / "kb")
    cat = Catalogue.load(REPO_ROOT / "kb" / "offres_points_pass" / "catalogue.json")
    resp = Responder(fiches, catalogue=cat)
    rag = Decision(Action.RAG, 7, "reponse_ancree", "test")
    for intent, f in fiches.items():
        if f.status != "catalogue":
            continue
        for script in ("arabic", "arabizi", "mixed"):
            reply = resp.render(rag, script, intent, intent)
            body = reply.text.rsplit("\n", 1)[0]  # last line = source citation (KB id, version)
            assert reply.template == "answer_catalogue" and "{" not in reply.text
            assert numbers_not_from(body, cat) == [], (intent, script, reply.text)
