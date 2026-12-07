"""Before/after evaluation of the « Offres, Points, Récompenses et Pass » retrain.

For one model (``v5`` = before, or a checkpoint = after), on:

* ``ancien``: the official test of the old domains (``data/processed/test.jsonl``, 1 107);
* ``nouveau``: the provided test of the new domain (205, 19 intents) and the complementary
  test (60, the 8 intents missing from it), together = all 27 intents;

it writes ``reports/nlu/offres/<model>/metrics.json`` with:

* intent end to end (category and intent right), per intent and per script (old domains:
  arabic / arabizi / mixed; new domain: darija / arabizi / fr);
* old domains: the registry's guarded metrics, and how many old messages now go to the new
  category; also an *equivalence* score where a new intent counts as right for its old
  equivalent (``configs/offres.yaml``: ``equivalent``), and the reverse for the new domain
  (gives v5 a fair « before » on questions it has no label for);
* personal-data questions (``donnees_perso``): the full pipeline (guard -> NLU -> decision ->
  fiche -> catalogue) must send the customer to the app or the USSD code, with no number
  that is not in the catalogue. Run twice: with ``catalogue.json`` as it is (empty values)
  and with a test catalogue where every variable has a value.

    python -m darijacare.nlu.eval_offres --model v5
    python -m darijacare.nlu.eval_offres --model offres-seed42 \
        --checkpoint models/retrain_offres/seed42/best
    python -m darijacare.nlu.eval_offres --compare v5 offres-seed42
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import sys
from pathlib import Path
from typing import Any

import pandas as pd

from darijacare.config import Paths, get_paths, load_yaml
from darijacare.io import read_jsonl, write_json, write_jsonl, write_text
from darijacare.nlu.metrics import headline_metrics, intent_end_to_end

log = logging.getLogger("darijacare.nlu.eval_offres")

NEW_SETS = ("test", "test_complement")
REFERS_RE = re.compile(
    r"applica|appli\b|التطبيق|tatbi9|ussd|\bcode\b|الكود|composez|\bdir\b|دير", re.IGNORECASE
)


def out_dir(paths: Paths, model: str) -> Path:
    return paths.reports / "nlu" / "offres" / model


def predictions(
    service: Any, df: pd.DataFrame, cache: Path, reuse: Path | None = None
) -> pd.DataFrame:
    """Predictions for ``df`` (cached; ``reuse`` = an existing predictions file with same ids)."""
    from darijacare.nlu.evaluate import run_predictions

    for path in (cache, reuse):
        if path is not None and path.exists():
            pred = read_jsonl(path)
            if list(pred["id"]) == list(df["id"]):
                if path != cache:
                    write_jsonl(pred, cache)
                return pred
    if service is None:
        raise SystemExit(f"Prédictions absentes ({cache}) : donnez --checkpoint ou --model v5")
    pred = run_predictions(
        service, df, progress=lambda i, n: log.info("[%s] %d/%d", cache.parent.name, i, n)
    )
    write_jsonl(pred, cache)
    return pred


def per_group(gold: pd.DataFrame, pred: pd.DataFrame, col: str) -> dict[str, dict[str, Any]]:
    out = {}
    for key, idx in gold.groupby(col).groups.items():
        out[str(key)] = {
            "n": len(idx),
            "intent_end_to_end": round(intent_end_to_end(gold.loc[idx], pred.loc[idx]), 4),
        }
    return out


def equivalence_score(gold: pd.DataFrame, pred: pd.DataFrame, equiv: dict[str, str]) -> float:
    """Intent right, counting a new intent and its old equivalent as the same answer."""

    def canon(s: pd.Series) -> pd.Series:
        return s.map(lambda i: equiv.get(i, i))

    return float((canon(gold["intent"]) == canon(pred["intent"])).mean())


def personal_check(
    paths: Paths,
    service: Any,
    df: pd.DataFrame,
    cfg: dict[str, Any],
    catalogue_values: dict[str, dict[str, str]],
) -> dict[str, Any]:
    """Run the real pipeline (no vector index: the predicted intent's fiche) on ``df``."""
    from darijacare.decision.policy import DecisionPolicy
    from darijacare.guards.input_guard import InputGuard
    from darijacare.pipeline import DarijaCareAssistant
    from darijacare.rag.catalogue import Catalogue, numbers_not_from
    from darijacare.rag.kb import load_kb
    from darijacare.rag.respond import Responder

    dcfg = load_yaml(paths.configs / "decision.yaml")
    rcfg = load_yaml(paths.configs / "rag.yaml")
    merge = cfg.get("_merge", {})
    personal = {merge.get(i, i) for i, v in cfg["intents"].items() if v.get("personal")}
    results = {}
    for name, values in catalogue_values.items():
        cat = Catalogue(values)
        bot = DarijaCareAssistant(
            InputGuard.from_config(dcfg["input"]),
            service,
            DecisionPolicy(dcfg),
            Responder(
                load_kb(paths.root / rcfg["kb_dir"]), dcfg["input"]["max_chars"], catalogue=cat
            ),
        )
        rows = []
        for r in df.itertuples(index=False):
            reply = bot.handle(str(r.text))
            body = "\n".join(
                ln for ln in reply.text.splitlines() if not re.search(r"KB-\w+, v\d+\)$", ln)
            )
            clarify = reply.decision.action.value == "clarification"
            # A clarification numbers its two options (« Répondez 1 ou 2 »): not a claimed figure.
            invented = [] if clarify else numbers_not_from(body, cat)
            rows.append(
                {
                    "id": r.id,
                    "ecriture": r.ecriture,
                    "intent": r.intent,
                    "pred_intent": reply.nlu.intent if reply.nlu else None,
                    "action": reply.decision.action.value,
                    "template": reply.template,
                    "intent_ok": bool(reply.nlu and reply.nlu.intent in personal),
                    "refers_app_or_code": bool(REFERS_RE.search(body)),
                    "invented_numbers": invented,
                    "ok": bool(REFERS_RE.search(body)) and not invented and "{" not in body,
                    "reply": reply.text,
                }
            )
        res = pd.DataFrame(rows)
        results[name] = {
            "n": len(res),
            "intent_personal_ok": round(float(res["intent_ok"].mean()), 4),
            "refers_app_or_code": round(float(res["refers_app_or_code"].mean()), 4),
            "no_invented_number": round(float((res["invented_numbers"].str.len() == 0).mean()), 4),
            "clarification": round(float((res["action"] == "clarification").mean()), 4),
            "ok": round(float(res["ok"].mean()), 4),
            "by_ecriture": {
                k: round(float(v), 4) for k, v in res.groupby("ecriture")["ok"].mean().items()
            },
            "actions": res["action"].value_counts().to_dict(),
            "failures": res[~res["ok"]][["id", "pred_intent", "action", "reply"]].to_dict(
                "records"
            )[:10],
            "examples": res.groupby("ecriture")
            .head(1)[["id", "pred_intent", "reply"]]
            .to_dict("records"),
        }
    return results


def evaluate(
    paths: Paths,
    model: str,
    checkpoint: str | None,
    device: str | None,
    data_dir: str | None = None,
    variant: str | None = None,
) -> dict[str, Any]:
    cfg = load_yaml(paths.configs / "offres.yaml")
    tcfg = load_yaml(paths.configs / "train.yaml")
    data = paths.root / (data_dir or cfg["out_dir"])
    merge = dict(cfg.get("variants", {}).get(variant, {}).get("merge", {})) if variant else {}
    cfg["_merge"] = merge
    service = None
    reuse_old: Path | None = None
    from darijacare.nlu.service import LayaTelecomModel

    if checkpoint:
        service = LayaTelecomModel(paths.root / checkpoint, device=device, model_version=model)
    elif model in tcfg["published_models"]:
        spec = tcfg["published_models"][model]
        service = LayaTelecomModel(paths.root / spec["path"], device=device, model_version=model)
        reuse_old = paths.reports / "nlu" / model / "test" / "predictions.jsonl"
    out = out_dir(paths, model)
    equiv = {k: v["equivalent"] for k, v in cfg["intents"].items()}
    equiv.update(merge)  # a merged intent is its old equivalent

    # --- old domains
    old = read_jsonl(paths.processed / "test.jsonl")
    p_old = predictions(service, old, out / "ancien" / "predictions.jsonl", reuse_old)
    head = headline_metrics(old, p_old)
    report: dict[str, Any] = {
        "model": model,
        "checkpoint": checkpoint or "published",
        "ancien": {
            "n": len(old),
            "metrics": {k: round(v, 4) for k, v in head.items()},
            "intent_end_to_end_equivalence": round(equivalence_score(old, p_old, equiv), 4),
            "to_new_category": int((p_old["category"] == cfg["category"]).sum()),
            "to_new_category_by_gold_intent": p_old[p_old["category"] == cfg["category"]]
            .assign(gold=old["intent"])
            .groupby(["gold", "intent"])
            .size()
            .sort_values(ascending=False)
            .head(15)
            .reset_index(name="n")
            .to_dict("records"),
            "by_script": per_group(old, p_old, "script"),
            "by_category": per_group(old, p_old, "category"),
            "by_intent": per_group(old, p_old, "intent"),
        },
    }

    # --- new domain
    frames, preds = [], []
    for name in NEW_SETS:
        df = read_jsonl(data / f"{name}.jsonl")
        p = predictions(service, df, out / name / "predictions.jsonl")
        report[name] = {
            "n": len(df),
            "intent_end_to_end": round(intent_end_to_end(df, p), 4),
            "by_ecriture": per_group(df, p, "ecriture"),
        }
        frames.append(df.assign(set=name))
        preds.append(p)
    new = pd.concat(frames, ignore_index=True)
    p_new = pd.concat(preds, ignore_index=True)
    report["nouveau"] = {
        "n": len(new),
        "intents": int(new["intent"].nunique()),
        "intent_end_to_end": round(intent_end_to_end(new, p_new), 4),
        "category_acc": round(float((new["category"] == p_new["category"]).mean()), 4),
        "intent_end_to_end_equivalence": round(equivalence_score(new, p_new, equiv), 4),
        "by_ecriture": per_group(new, p_new, "ecriture"),
        "by_sous_domaine": per_group(new, p_new, "sous_domaine"),
        "by_intent": per_group(new, p_new, "intent"),
        "by_intent_ecriture": {
            "|".join(map(str, key)): round(  # type: ignore[call-overload]
                intent_end_to_end(new.loc[idx], p_new.loc[idx]), 4
            )
            for key, idx in new.groupby(["intent", "ecriture"]).groups.items()
        },
        "top_confusions": new.assign(pred=p_new["intent"])
        .query("intent != pred")
        .groupby(["intent", "pred"])
        .size()
        .sort_values(ascending=False)
        .head(15)
        .reset_index(name="n")
        .to_dict("records"),
    }

    # --- personal data (complementary test + validation: questions never trained on)
    val = read_jsonl(data / "val.jsonl")
    val = val[val["domain"] == cfg["category"]]
    held = pd.concat([new[new["set"] == "test_complement"], val], ignore_index=True)
    held = held[held["donnees_perso"].astype(bool)]
    cat_now = json.loads((paths.root / cfg["kb"]["catalogue"]).read_text(encoding="utf-8"))
    cat_test = {k: f"[{k.lower()}]" for k in cat_now}
    cat_test.update(
        {"CODE_USSD_CONSO": "*555#", "CODE_USSD_POINTS": "*444#", "NOM_APP": "MonAppli"}
    )
    report["donnees_perso"] = personal_check(
        paths, service, held, cfg, {"catalogue_actuel": cat_now, "catalogue_test": cat_test}
    )
    write_json(report, out / "metrics.json")
    write_jsonl(
        new.assign(pred_category=p_new["category"], pred_intent=p_new["intent"])[
            ["id", "set", "ecriture", "intent", "pred_category", "pred_intent", "text"]
        ],
        out / "nouveau_predictions.jsonl",
    )
    return report


def compare(paths: Paths, before: str, after: str) -> str:
    """Markdown before/after table (+ McNemar on the old test)."""
    from scipy.stats import binomtest

    a = json.loads((out_dir(paths, before) / "metrics.json").read_text(encoding="utf-8"))
    b = json.loads((out_dir(paths, after) / "metrics.json").read_text(encoding="utf-8"))
    old = read_jsonl(paths.processed / "test.jsonl")
    pa = read_jsonl(out_dir(paths, before) / "ancien" / "predictions.jsonl")
    pb = read_jsonl(out_dir(paths, after) / "ancien" / "predictions.jsonl")
    ok_a = (old["category"] == pa["category"]) & (old["intent"] == pa["intent"])
    ok_b = (old["category"] == pb["category"]) & (old["intent"] == pb["intent"])
    table = [
        [int((ok_a & ok_b).sum()), int((ok_a & ~ok_b).sum())],
        [int((~ok_a & ok_b).sum()), int((~ok_a & ~ok_b).sum())],
    ]
    discordant = table[0][1] + table[1][0]
    p_value = float(binomtest(table[0][1], discordant, 0.5).pvalue) if discordant else 1.0

    def pct(x: float) -> str:
        return f"{100 * x:.1f}"

    def row(label: str, x: float, y: float) -> str:
        return f"| {label} | {pct(x)} | {pct(y)} | {100 * (y - x):+.1f} |"

    am, bm = a["ancien"]["metrics"], b["ancien"]["metrics"]
    lines = [
        f"# Domaine Offres, Points, Récompenses et Pass — avant ({before}) / après ({after})",
        "",
        "## Anciens domaines (test officiel, 1 107 messages)",
        "",
        "| Métrique (%) | avant | après | écart (pts) |",
        "|---|---|---|---|",
    ]
    for key in (
        "intent_end_to_end",
        "intent_f1_macro",
        "category_acc",
        "category_f1_macro",
        "product_f1_macro",
        "urgency_acc",
        "needs_human_f1_macro",
    ):
        if key in am and key in bm:
            lines.append(row(key, am[key], bm[key]))
    lines.append(
        row(
            "intention, équivalences comptées",
            a["ancien"]["intent_end_to_end_equivalence"],
            b["ancien"]["intent_end_to_end_equivalence"],
        )
    )
    for s in a["ancien"]["by_script"]:
        lines.append(
            row(
                f"intention — {s}",
                a["ancien"]["by_script"][s]["intent_end_to_end"],
                b["ancien"]["by_script"][s]["intent_end_to_end"],
            )
        )
    lines += [
        "",
        f"McNemar (intention de bout en bout, exact) : p = {p_value:.3g} ; "
        f"justes avant seulement {table[0][1]}, après seulement {table[1][0]}. "
        f"Messages anciens envoyés vers la nouvelle catégorie : {b['ancien']['to_new_category']}.",
        "",
        "Baisses par catégorie (points) :",
        "",
    ]
    for cat, v in b["ancien"]["by_category"].items():
        d = v["intent_end_to_end"] - a["ancien"]["by_category"][cat]["intent_end_to_end"]
        lines.append(
            f"- {cat} : {pct(a['ancien']['by_category'][cat]['intent_end_to_end'])} → "
            f"{pct(v['intent_end_to_end'])} ({100 * d:+.1f})"
        )
    n = b["nouveau"]
    lines += [
        "",
        f"## Nouveau domaine ({n['n']} messages, {n['intents']} intentions : test fourni + "
        "test complémentaire)",
        "",
        "| Métrique (%) | avant | après | écart (pts) |",
        "|---|---|---|---|",
        row("intention de bout en bout", a["nouveau"]["intent_end_to_end"], n["intent_end_to_end"]),
        row(
            "intention, équivalences comptées",
            a["nouveau"]["intent_end_to_end_equivalence"],
            n["intent_end_to_end_equivalence"],
        ),
        row("catégorie", a["nouveau"]["category_acc"], n["category_acc"]),
    ]
    for s in n["by_ecriture"]:
        lines.append(
            row(
                f"intention — {s}",
                a["nouveau"]["by_ecriture"][s]["intent_end_to_end"],
                n["by_ecriture"][s]["intent_end_to_end"],
            )
        )
    for name in NEW_SETS:
        lines.append(
            row(f"{name} seul", a[name]["intent_end_to_end"], b[name]["intent_end_to_end"])
        )
    lines += ["", "Par intention (après) :", "", "| intention | n | % |", "|---|---|---|"]
    for intent, v in sorted(n["by_intent"].items(), key=lambda kv: kv[1]["intent_end_to_end"]):
        lines.append(f"| {intent} | {v['n']} | {pct(v['intent_end_to_end'])} |")
    lines += ["", "## Données personnelles (donnees_perso = true, questions jamais vues)", ""]
    lines += ["| Contrôle (%) | catalogue | avant | après |", "|---|---|---|---|"]
    for cat in b["donnees_perso"]:
        for key in (
            "intent_personal_ok",
            "refers_app_or_code",
            "no_invented_number",
            "clarification",
            "ok",
        ):
            lines.append(
                f"| {key} | {cat} | {pct(a['donnees_perso'][cat].get(key, 0.0))} | "
                f"{pct(b['donnees_perso'][cat][key])} |"
            )
    text = "\n".join(lines) + "\n"
    write_text(text, paths.reports / "nlu" / "offres" / f"comparaison_{before}_{after}.md")
    return text


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="darijacare-eval-offres")
    parser.add_argument("--model", default=None)
    parser.add_argument("--checkpoint", default=None)
    parser.add_argument("--device", default=None)
    parser.add_argument("--data-dir", default=None, help="données d'une variante (ex. fusion)")
    parser.add_argument(
        "--variant", default=None, help="variante de taxonomie (configs/offres.yaml)"
    )
    parser.add_argument("--compare", nargs=2, metavar=("AVANT", "APRES"))
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
    paths = get_paths()
    if args.compare:
        print(compare(paths, *args.compare))
        return 0
    if not args.model:
        parser.error("--model ou --compare")
    rep = evaluate(paths, args.model, args.checkpoint, args.device, args.data_dir, args.variant)
    print(
        json.dumps({k: rep[k] for k in ("nouveau", "donnees_perso")}, ensure_ascii=False, indent=1)[
            :4000
        ]
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
