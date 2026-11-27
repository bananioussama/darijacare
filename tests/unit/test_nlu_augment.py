"""Training noise and loss weighting added to the retraining recipe."""

from __future__ import annotations

import random
from pathlib import Path

import pytest
import yaml

from darijacare.nlu.augment import add_noise, eligible, noisy_word
from darijacare.nlu.train import RetrainConfig, item_weights

REPO_ROOT = Path(__file__).resolve().parents[2]


# --- noise -----------------------------------------------------------------------


def test_add_noise_is_deterministic_for_a_seed() -> None:
    text = "chargit 20dh w ma wslatni walo, 3afak chofo lia"
    assert add_noise(text, random.Random(7), 0.12) == add_noise(text, random.Random(7), 0.12)


def test_add_noise_changes_at_least_one_word() -> None:
    text = "salam internet dyal dar maqtou3"
    for seed in range(50):
        assert add_noise(text, random.Random(seed), 0.0) != text


def test_add_noise_keeps_placeholders_and_long_numbers() -> None:
    text = "3iyto lia men <TEL> wla 06XXXXXXXX had 123456 bla walo"
    for seed in range(200):
        noisy = add_noise(text, random.Random(seed), 1.0)
        for kept in ("<TEL>", "06XXXXXXXX", "123456"):
            assert kept in noisy


def test_add_noise_without_eligible_word_returns_text() -> None:
    assert add_noise("ok 20 <TEL>", random.Random(1), 1.0) == "ok 20 <TEL>"


def test_noisy_word_changes_length_by_one_at_most() -> None:
    rng = random.Random(3)
    for word in ("chargit", "الكونيكسيون", "facture", "wslatni"):
        for _ in range(100):
            out = noisy_word(word, rng)
            assert out and abs(len(out) - len(word)) <= 1


def test_arabic_words_get_no_latin_letters() -> None:
    rng = random.Random(5)
    for _ in range(200):
        out = noisy_word("مقطوعة", rng)
        assert not any("a" <= ch.lower() <= "z" for ch in out)


def test_eligible_words() -> None:
    assert eligible("walo") and eligible("الدار")
    assert not eligible("w") and not eligible("<TEL>") and not eligible("2024")


# --- weighting -------------------------------------------------------------------


def _item(qtype: str) -> dict:
    return {"q": {"t": qtype}, "state_ids": [1], "target": [0.5, 0.5], "qtype": 0, "k": 2}


def test_item_weights_only_for_needs_human_yes() -> None:
    rows = [{"expected": {"needs_human": True}}, {"expected": {"needs_human": False}}]
    items = [[_item("choice"), _item("noul"), _item("score")], [_item("choice"), _item("noul")]]
    assert item_weights(items, rows, 2.0) == [[1.0, 2.0, 1.0], [1.0, 1.0]]


def test_weighted_loss_matches_laya_with_unit_weights() -> None:
    torch = pytest.importorskip("torch")
    train = pytest.importorskip("laya.train")
    from darijacare.nlu.train import weighted_soft_ce

    torch.manual_seed(0)
    logits = torch.randn(4, 3)
    target = torch.softmax(torch.randn(4, 3), -1)
    mask = torch.tensor([[True, True, True], [True, True, False]] * 2)
    ones = torch.ones(4)
    expected = train.soft_ce_loss(logits, target, mask)
    assert torch.allclose(weighted_soft_ce(logits, target, mask, ones), expected)
    heavier = torch.tensor([3.0, 1.0, 1.0, 1.0])
    assert weighted_soft_ce(logits, target, mask, heavier) > expected


def test_retrain_config_reads_the_additions() -> None:
    cfg = yaml.safe_load((REPO_ROOT / "configs" / "train.yaml").read_text(encoding="utf-8"))
    rc = RetrainConfig.from_mapping(cfg["retrain"])
    assert rc.augment_prob == 0.3 and rc.needs_human_pos_weight == 2.0
    assert RetrainConfig().augment_prob == 0.0 and RetrainConfig().needs_human_pos_weight == 1.0
