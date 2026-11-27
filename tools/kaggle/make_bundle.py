"""Build ``dist/darijacare-src.zip``: the code that ``notebooks/retrain_kaggle.ipynb`` runs.

Upload the zip as a private Kaggle dataset and add it as the notebook's input.

Contents: the files git tracks or would track (``.gitignore`` keeps out ``data/``, ``models/``,
``.env`` and build outputs), minus the web interface, plus the train and validation splits with
the taxonomy and the dataset's licence and attribution (public data, CC BY 4.0). The notebook
checks the splits against their SHA-256 hashes. The official test set never leaves this computer:
it is opened only for the final evaluation.

Usage: ``uv run python tools/kaggle/make_bundle.py``
"""

from __future__ import annotations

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


def bundle_files(root: Path = ROOT) -> list[str]:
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
    missing = [f for f in DATA_FILES if not (root / f).is_file()]
    if missing:
        raise SystemExit(f"Données manquantes (lancez « uv run dvc repro ») : {missing}")
    return sorted(files) + list(DATA_FILES)


def main() -> int:
    """Write the zip and print a short summary."""
    files = bundle_files()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in files:
            zf.write(ROOT / f, f)
    size = OUT.stat().st_size / 1e6
    print(f"{OUT} : {len(files)} fichiers, {size:.1f} Mo (sans test officiel ni secrets)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
