"""Validate that only the expected encrypted report format goes to Pages."""

import base64
import json
import re
import sys
from pathlib import Path


def check(path):
    if {entry.name for entry in path.iterdir()} != {"classes.json", "records"}:
        raise ValueError("Unexpected files in release directory")
    catalogue = json.loads((path / "classes.json").read_text(encoding="utf-8"))
    if set(catalogue) != {"demo", "classes"} or catalogue["demo"] is not False or not catalogue["classes"]:
        raise ValueError("Invalid release catalogue")
    for entry in catalogue["classes"]:
        if set(entry) != {"id", "label"} or not re.fullmatch(r"[0-9a-z-]+", entry["id"]) or not entry["label"]:
            raise ValueError("Invalid class entry")
    files = list((path / "records").iterdir())
    if not files:
        raise ValueError("No reports in release")
    for file in files:
        if not re.fullmatch(r"[0-9a-f]{64}\.json", file.name) or file.is_symlink():
            raise ValueError("Unexpected record path")
        record = json.loads(file.read_text(encoding="utf-8"))
        if set(record) != {"hint", "salt", "iv", "ciphertext"} or len(record["hint"]) != 1:
            raise ValueError("Unexpected record schema")
        salt, iv, ciphertext = (base64.b64decode(record[key], validate=True) for key in ("salt", "iv", "ciphertext"))
        if len(salt) != 16 or len(iv) != 12 or len(ciphertext) <= 16:
            raise ValueError("Invalid encrypted record")
    print(f"Checked {len(files)} encrypted records.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
