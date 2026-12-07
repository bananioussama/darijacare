"""Build ``dist/darijacare-src.zip``: the code that ``notebooks/retrain_kaggle.ipynb`` runs.

Upload the zip as a private Kaggle dataset and add it as the notebook's input.

Contents: the files git tracks or would track (``.gitignore`` keeps out ``data/``, ``models/``,
``.env`` and build outputs), minus the web interface, plus the train and validation splits with
the taxonomy and the dataset's licence and attribution (public data, CC BY 4.0). The notebook
checks the splits against their SHA-256 hashes. The official test set never leaves this computer:
it is opened only for the final evaluation.

Usage: ``uv run python tools/kaggle/make_bundle.py``

``--offres`` builds ``dist/darijacare-src-offres.zip`` instead, for the « Offres, Points,
Récompenses et Pass » retrain (``notebooks/retrain_offres_kaggle.ipynb``): it also ships the
mixed train and validation files and the extended taxonomy of
``data/domains/offres_points_pass/``, never its test files.
"""

from __future__ import annotations

import argparse
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "dist" / "darijacare-src.zip"
EXCLUDED_DIRS = ("frontend/", "deploy/", "dist/")
FORBIDDEN = (".env", ".jsonl", ".safetensors", ".pt", ".key", ".pem")
"""Never shipped from the git listing, even if .gitignore were changed by mistake."""
DATA_FILES = (
    "data/processed/train.jsonl",
    "data/processed/val.jsonl",
    "data/raw/telecom_taxonomy.json",
    "data/raw/ATTRIBUTION.md",
    "data/raw/LICENSE.txt",
)
"""Data shipped on purpose; ``test.jsonl`` is not among them."""
OFFRES_FILES = (
    "data/domains/offres_points_pass/train.jsonl",
    "data/domains/offres_points_pass/val.jsonl",
    "data/domains/offres_points_pass/telecom_taxonomy.json",
)
"""Extra data of ``--offres`` (no test file)."""


def bundle_files(root: Path = ROOT, extra: tuple[str, ...] = ()) -> list[str]:
    """Repository files to ship, as POSIX paths relative to ``root``."""
    listed = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        cwd=root,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.splitlines()
    files = [f for f in listed if not f.startswith(EXCLUDED_DIRS) and (root / f).is_file()]
    bad = [f for f in files if f.endswith(FORBIDDEN)]
    if bad:
        raise SystemExit(f"Fichiers interdits dans le paquet : {bad}")
    data = DATA_FILES + extra
    missing = [f for f in data if not (root / f).is_file()]
    if missing:
        raise SystemExit(f"Données manquantes (lancez « uv run dvc repro ») : {missing}")
    return sorted(f for f in files if f not in data) + list(data)


def main() -> int:
    """Write the zip and print a short summary."""
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--offres", action="store_true", help="paquet du domaine Offres/Points/Pass"
    )
    parser.add_argument(
        "--offres-dir",
        default="data/domains/offres_points_pass",
        help="dossier des données du domaine (variante de mélange)",
    )
    args = parser.parse_args()
    name = Path(args.offres_dir).name.replace("offres_points_pass", "offres").replace("_", "-")
    out = OUT.with_name(f"darijacare-src-{name}.zip") if args.offres else OUT
    extra = tuple(
        f.replace("data/domains/offres_points_pass", args.offres_dir) for f in OFFRES_FILES
    )
    files = bundle_files(extra=extra if args.offres else ())
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in files:
            zf.write(ROOT / f, f)
    size = out.stat().st_size / 1e6
    print(f"{out} : {len(files)} fichiers, {size:.1f} Mo (sans test officiel ni secrets)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
