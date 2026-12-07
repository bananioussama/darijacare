"""Domain « Offres, Points, Récompenses et Pass »: conversion, split and mix with the old data.

The inwi dataset (``configs/offres.yaml`` -> ``source.dir``) comes as question/answer rows
(``intent, sous_domaine, script = darija/arabizi/fr, question, reponse, donnees_perso``).
DarijaCare's NLU is a classifier, so the question/answer file is the right one: the question
becomes the message, the intent its label, and the answer goes to the knowledge base (RAG),
where its ``{VARIABLES}`` are filled from ``catalogue.json`` at answer time.

Steps (all deterministic, seed in the config):

1. convert each row to the DarijaCare row format (``text``, ``text_norm``, ``script``,
   ``category``, ``intent``, ``product``, ``urgency``, ``needs_human`` ...); the side labels
   the dataset does not provide come from the config (aligned on the equivalent old intent);
2. hold out, from the dataset's train file and *by base question* (the 5 variants of a
   question stay together): a validation set (one base question per intent, used to pick the
   epoch) and a complementary test for the intents missing from the provided test (one base
   question per script for the intents about personal data);
3. mix the remaining new rows (70 %) with old training rows (30 %, equal share per old intent);
4. validation = all old validation rows + the new validation rows (column ``domain``);
5. write the extended taxonomy (old 12 categories + the new one) and a manifest with hashes.

The provided test file is kept apart, untouched: ``test.jsonl`` here is that file converted.

    python -m darijacare.data.offres        # données
    python -m darijacare.data.offres kb     # kb/_source/offres_points_pass.yaml + catalogue.json
"""

from __future__ import annotations

import json
import logging
import os
import random
import re
import shutil
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

import pandas as pd

from darijacare.config import Paths, get_paths, load_yaml
from darijacare.data.normalize import Normalizer, NormalizerConfig
from darijacare.data.scripts import detect_script
from darijacare.io import read_jsonl, sha256_file, write_json, write_jsonl

log = logging.getLogger("darijacare.data.offres")

OLD_DOMAIN = "ancien"
NEW_DOMAIN = "offres_points_pass"
BOX_RE = re.compile(r"\bbox\b|بوكس|البوكس|لابوكس|4g|5g", re.IGNORECASE)


def base_id(row_id: str) -> str:
    """``comparer_offres_fr_01_3`` -> ``comparer_offres_fr_01`` (the base question)."""
    return row_id.rsplit("_", 1)[0]


def source_dir(paths: Paths, cfg: dict[str, Any]) -> Path:
    env = os.environ.get("DARIJACARE_OFFRES_DIR")
    return Path(env) if env else (paths.root / cfg["source"]["dir"]).resolve()


def convert(df: pd.DataFrame, cfg: dict[str, Any], normalizer: Normalizer) -> pd.DataFrame:
    """Dataset rows -> DarijaCare rows (same columns as ``data/processed``, plus extras)."""
    intents = cfg["intents"]
    unknown = sorted(set(df["intent"]) - set(intents))
    if unknown:
        raise ValueError(f"Intentions absentes de configs/offres.yaml : {unknown}")
    rows = []
    for r in df.itertuples(index=False):
        spec = intents[r.intent]
        question, row_id = str(r.question), str(r.id)
        product = spec["product"]
        if spec.get("product_if_box") and BOX_RE.search(question):
            product = spec["product_if_box"]
        rows.append(
            {
                "id": f"offres-{row_id}",
                "text": question,
                "text_norm": normalizer(question),
                "script": cfg["script_map"].get(r.script) or detect_script(question),
                "category": cfg["category"],
                "intent": r.intent,
                "product": product,
                "urgency": int(spec["urgency"]),
                "needs_human": bool(spec.get("needs_human", False)),
                "persona": "",
                "generator": "inwi-offres-generate.py",
                "round": 0,
                "domain": NEW_DOMAIN,
                "ecriture": r.script,
                "sous_domaine": r.sous_domaine,
                "donnees_perso": bool(r.donnees_perso),
                "augmente": bool(r.augmente),
                "base_id": base_id(row_id),
                "reponse": r.reponse,
            }
        )
    return pd.DataFrame(rows)


def pick_bases(
    df: pd.DataFrame, intents: list[str], n_per_intent: int, rng: random.Random, per_script: bool
) -> set[str]:
    """Choose base questions to hold out, rotating scripts so they stay balanced."""
    chosen: set[str] = set()
    scripts = sorted(df["ecriture"].unique())
    for turn, intent in enumerate(intents):
        sub = df[(df["intent"] == intent) & ~df["base_id"].isin(chosen)]
        by_script: dict[str, list[str]] = defaultdict(list)
        for b, s in sub[["base_id", "ecriture"]].drop_duplicates().itertuples(index=False):
            by_script[s].append(b)
        order = scripts if per_script else [scripts[(turn + k) % len(scripts)] for k in range(3)]
        wanted = len(scripts) if per_script else n_per_intent
        for s in order:
            if wanted == 0:
                break
            if by_script[s]:
                chosen.add(rng.choice(sorted(by_script[s])))
                wanted -= 1
    return chosen


def extended_taxonomy(
    old: dict[str, Any], cfg: dict[str, Any], exclude: set[str] | None = None
) -> dict[str, Any]:
    """Old taxonomy + the new category (old wording kept verbatim: the model was trained on it).

    ``exclude``: new intents left out (merged into an old intent, see :func:`relabel`).
    """
    exclude = exclude or set()
    tax: dict[str, Any] = json.loads(json.dumps(old))
    name = cfg["category"]
    if name in tax["categories"]:
        raise ValueError(f"Catégorie déjà présente : {name}")
    old_intents = {i for c in tax["categories"].values() for i in c["intents"]}
    clash = old_intents & set(cfg["intents"])
    if clash:
        raise ValueError(f"Noms d'intention déjà utilisés : {sorted(clash)}")
    tax["categories"][name] = {
        "description": " ".join(cfg["category_description"].split()),
        "intents": {
            k: {"description": v["description"], "bitext": [], "example": ""}
            for k, v in cfg["intents"].items()
            if k not in exclude
        },
    }
    n_new = len(tax["categories"][name]["intents"])
    tax["note"] = tax.get("note", "") + (
        f" DarijaCare extension: category {name} ({n_new} intents) from the inwi "
        "« Offres, Points, Récompenses et Pass » dataset."
    )
    return tax


def load_extended_taxonomy(paths: Paths | None = None) -> Any:
    """:class:`~darijacare.data.taxonomy.Taxonomy` of the old categories + the new domain."""
    from darijacare.data.taxonomy import taxonomy_from_dict

    paths = paths or get_paths()
    cfg = load_yaml(paths.configs / "offres.yaml")
    old = json.loads((paths.raw / "telecom_taxonomy.json").read_text(encoding="utf-8"))
    return taxonomy_from_dict(extended_taxonomy(old, cfg))


def relabel(df: pd.DataFrame, merge: dict[str, str], old_tax: dict[str, Any]) -> pd.DataFrame:
    """Rows of a merged new intent take the old intent and its category (``intent_source`` kept)."""
    i2c = {i: c for c, b in old_tax["categories"].items() for i in b["intents"]}
    out = df.copy()
    out["intent_source"] = out["intent"]
    mask = out["intent"].isin(list(merge))
    out.loc[mask, "intent"] = out.loc[mask, "intent"].map(merge)
    out.loc[mask, "category"] = out.loc[mask, "intent"].map(i2c)
    return out


def sample_old(old: pd.DataFrame, n: int, seed: int) -> pd.DataFrame:
    """``n`` old rows, an equal share per intent (the remainder spread at random)."""
    rng = random.Random(seed)
    intents = sorted(old["intent"].unique())
    base, extra = divmod(n, len(intents))
    bonus = set(rng.sample(intents, extra))
    parts = []
    for i, intent in enumerate(intents):
        k = base + (1 if intent in bonus else 0)
        parts.append(old[old["intent"] == intent].sample(k, random_state=seed + i))
    out: pd.DataFrame = pd.concat(parts).assign(domain=OLD_DOMAIN)
    return out


def build(
    paths: Paths | None = None,
    new_share: float | None = None,
    out_dir: str | None = None,
    variant: str | None = None,
    all_old: bool = False,
    repeat_new: int = 1,
) -> dict[str, Any]:
    """Run every step and write ``out_dir``; returns the manifest."""
    paths = paths or get_paths()
    cfg = load_yaml(paths.configs / "offres.yaml")
    dcfg = load_yaml(paths.configs / "data.yaml")
    seed = int(cfg["seed"])
    src = source_dir(paths, cfg)
    out = paths.root / (out_dir or cfg["out_dir"])
    out.mkdir(parents=True, exist_ok=True)
    normalizer = Normalizer(NormalizerConfig.from_mapping(dcfg["normalize"]))

    raw_train = pd.read_json(src / cfg["source"]["train"], lines=True)
    raw_test = pd.read_json(src / cfg["source"]["test"], lines=True)
    new_train = convert(raw_train, cfg, normalizer)
    new_test = convert(raw_test, cfg, normalizer)
    leak = set(new_train["base_id"]) & set(new_test["base_id"])
    if leak:
        raise ValueError(f"Questions de base communes au train et au test fournis : {leak}")

    intents = list(cfg["intents"])
    rng = random.Random(seed)
    missing = [i for i in intents if i not in set(new_test["intent"])]
    personal = {i for i, v in cfg["intents"].items() if v.get("personal")}
    scfg = cfg["split"]
    per_script = bool(scfg["complement_bases_per_script_if_personal"])
    n_comp = int(scfg["complement_bases_per_intent"])
    comp_bases = pick_bases(
        new_train, [i for i in missing if not (per_script and i in personal)], n_comp, rng, False
    ) | pick_bases(
        new_train, [i for i in missing if per_script and i in personal], n_comp, rng, True
    )
    rest = new_train[~new_train["base_id"].isin(comp_bases)]
    val_bases = pick_bases(rest, intents, int(scfg["val_bases_per_intent"]), rng, per_script=False)
    new_complement = new_train[new_train["base_id"].isin(comp_bases)]
    new_val = new_train[new_train["base_id"].isin(val_bases)]
    new_fit = new_train[~new_train["base_id"].isin(comp_bases | val_bases)]
    # Variante (ex. « fusion ») : les intentions nouvelles en double d'une ancienne prennent
    # l'étiquette ancienne. Le découpage ci-dessus est fait avant : il reste identique.
    merge: dict[str, str] = dict(cfg.get("variants", {}).get(variant, {}).get("merge", {}))
    old_tax = json.loads((paths.raw / "telecom_taxonomy.json").read_text(encoding="utf-8"))
    if merge:
        new_fit, new_val, new_test, new_complement = (
            relabel(d, merge, old_tax) for d in (new_fit, new_val, new_test, new_complement)
        )

    old_train = read_jsonl(paths.processed / "train.jsonl")
    old_val = read_jsonl(paths.processed / "val.jsonl").assign(domain=OLD_DOMAIN)
    share = float(new_share if new_share is not None else cfg["mix"]["new_share"])
    if all_old:  # tout l'ancien train (contre l'oubli) ; le nouveau domaine répété repeat_new fois
        old_fit = old_train.assign(domain=OLD_DOMAIN)
    else:
        n_old = round(len(new_fit) * (1 - share) / share)
        old_fit = sample_old(old_train, n_old, seed)
    train = pd.concat([*([new_fit] * max(1, repeat_new)), old_fit], ignore_index=True)
    train = train.sample(frac=1.0, random_state=seed).reset_index(drop=True)
    val = pd.concat([old_val, new_val], ignore_index=True)

    tax = extended_taxonomy(old_tax, cfg, exclude=set(merge))
    (out / "telecom_taxonomy.json").write_text(
        json.dumps(tax, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    files = {
        "train.jsonl": train,
        "val.jsonl": val,
        "test.jsonl": new_test,
        "test_complement.jsonl": new_complement,
    }
    for name, df in files.items():
        write_jsonl(df, out / name)
    shutil.copyfile(src / cfg["source"]["catalogue"], out / "catalogue.json")

    def counts(df: pd.DataFrame, col: str) -> dict[str, int]:
        return {str(k): int(v) for k, v in df[col].value_counts().sort_index().items()}

    manifest = {
        "source_dir": str(src),
        "source_sha256": {
            k: sha256_file(src / cfg["source"][k]) for k in ("train", "test", "catalogue")
        },
        "files": {
            name: {"rows": len(df), "sha256": sha256_file(out / name)} for name, df in files.items()
        }
        | {"telecom_taxonomy.json": {"sha256": sha256_file(out / "telecom_taxonomy.json")}},
        "train_mix": {
            "new_rows": len(new_fit),
            "repeat_new": max(1, repeat_new),
            "old_rows": len(old_fit),
            "new_share": round(len(new_fit) * max(1, repeat_new) / len(train), 4),
            "old_intents": int(old_fit["intent"].nunique()),
        },
        "val": counts(val, "domain"),
        "held_out_bases": {
            "val": sorted(val_bases),
            "test_complement": sorted(comp_bases),
        },
        "intents_missing_from_provided_test": missing,
        "test_by_ecriture": counts(new_test, "ecriture"),
        "test_complement_by_intent": counts(new_complement, "intent"),
        "personal_rows": {
            "train": int(new_fit["donnees_perso"].sum()),
            "val": int(new_val["donnees_perso"].sum()),
            "test": int(new_test["donnees_perso"].sum()),
            "test_complement": int(new_complement["donnees_perso"].sum()),
        },
        "taxonomy": {
            "categories": len(tax["categories"]),
            "intents": sum(len(c["intents"]) for c in tax["categories"].values()),
        },
    }
    write_json(manifest, out / "manifest.json")
    return manifest


KB_LANG = {"darija": "ar", "arabizi": "arabizi", "fr": "fr"}


def build_kb_source(paths: Paths | None = None) -> Path:
    """Write ``kb/_source/<category>.yaml`` (fiche sources) and copy ``catalogue.json``.

    Steps = the dataset answer in each script (one per intent and script); objet = the first
    non-augmented base question of the train file. ``kb-generate`` then writes the fiches.
    """
    import yaml

    paths = paths or get_paths()
    cfg = load_yaml(paths.configs / "offres.yaml")
    kcfg = cfg["kb"]
    src = source_dir(paths, cfg)
    df = pd.read_json(src / cfg["source"]["train"], lines=True)
    entries: dict[str, Any] = {}
    for intent, spec in cfg["intents"].items():
        sub = df[df["intent"] == intent]
        titles = kcfg["titles"][intent]
        entry: dict[str, Any] = {"status": "catalogue"}
        for script, lang in KB_LANG.items():
            rows = sub[sub["script"] == script].sort_values("id")
            answers = rows["reponse"].unique()
            if len(answers) != 1:
                raise ValueError(f"{intent}/{script} : {len(answers)} réponses différentes")
            base = rows[~rows["augmente"]]
            entry[f"title_{lang}"] = titles[("fr", "ar", "arabizi").index(lang)]
            entry[f"objet_{lang}"] = str((base if len(base) else rows)["question"].iloc[0])
            entry[f"etapes_{lang}"] = [ln.strip() for ln in answers[0].splitlines() if ln.strip()]
            entry[f"conditions_{lang}"] = [kcfg["conditions"][lang]]
            lim = kcfg["limites_personnelles" if spec.get("personal") else "limites"]
            entry[f"limites_{lang}"] = [lim[lang]]
            entry[f"escalade_{lang}"] = kcfg["escalade"][lang]
        entries[intent] = entry
    out = paths.root / "kb" / "_source" / f"{cfg['category']}.yaml"
    header = (
        "# Source des fiches du domaine Offres, Points, Récompenses et Pass (statut catalogue).\n"
        "# Générée par « python -m darijacare.data.offres kb » depuis le jeu inwi et\n"
        "# configs/offres.yaml : ne pas modifier à la main (modifier la source puis régénérer).\n"
    )
    out.write_text(
        header + yaml.safe_dump(entries, allow_unicode=True, sort_keys=False, width=1000),
        encoding="utf-8",
        newline="\n",
    )
    cat_out = paths.root / kcfg["catalogue"]
    cat_out.parent.mkdir(parents=True, exist_ok=True)
    if not cat_out.exists():  # never overwrite values the team has filled in
        shutil.copyfile(src / cfg["source"]["catalogue"], cat_out)
    return out


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
    if sys.argv[1:] == ["kb"]:
        print(build_kb_source())
        return 0
    args = sys.argv[1:]
    # Variante : python -m darijacare.data.offres --new-share 0.3 --out-dir data/domains/...
    share = float(args[args.index("--new-share") + 1]) if "--new-share" in args else None
    out_dir = args[args.index("--out-dir") + 1] if "--out-dir" in args else None
    variant = args[args.index("--variant") + 1] if "--variant" in args else None
    repeat = int(args[args.index("--repeat-new") + 1]) if "--repeat-new" in args else 1
    manifest = build(
        new_share=share,
        out_dir=out_dir,
        variant=variant,
        all_old="--all-old" in args,
        repeat_new=repeat,
    )
    shown = {k: v for k, v in manifest.items() if k != "held_out_bases"}
    print(json.dumps(shown, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
