"""Check the encrypted transport format without opening any student record."""

import base64
import json
import sys
from pathlib import Path


def check_envelope(path):
    envelope = json.loads(path.read_text(encoding="utf-8"))
    if set(envelope) != {"version", "salt", "iv", "ciphertext"} or envelope["version"] != 1:
        raise ValueError("Invalid staff envelope")
    salt, iv, ciphertext = (base64.b64decode(envelope[key], validate=True) for key in ("salt", "iv", "ciphertext"))
    if len(salt) != 16 or len(iv) != 12 or len(ciphertext) <= 16:
        raise ValueError("Invalid staff envelope lengths")
    print("Verified encrypted staff release.")


if __name__ == "__main__":
    check_envelope(Path(sys.argv[1]))
