"""Build a password-encrypted Adab staff release and its local preview."""

import argparse
import hashlib
import json
import re
import secrets
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

if __package__:
    from .assessment import INVALID, calculate
    from .build_data import CLASSES, as_json, encode, normalized_name, read_students
else:
    from assessment import INVALID, calculate
    from build_data import CLASSES, as_json, encode, normalized_name, read_students

CONTEXT = b"adab:staff:v1"


def build_staff(source, output, school_code, password):
    if not re.fullmatch(r"[0-9]{8}", school_code) or len(password) < 24:
        raise ValueError("Expected an eight-digit school code and a generated password.")
    students = [(class_id, *student) for class_id, _, filename in CLASSES
                for student in read_students(source / filename)]
    results = calculate(students, normalized_name)
    groups = {class_id: {"id": class_id, "label": label, "students": []}
              for class_id, label, _ in CLASSES}
    for class_id, row, given, family, grades in students:
        groups[class_id]["students"].append({
            "row": row, "student": f"{given} {family}", "grades": grades,
            "statistics": results[class_id, row],
        })
    for group in groups.values():
        group["students"].sort(key=lambda student: student["row"])
    salt, iv = secrets.token_bytes(16), secrets.token_bytes(12)
    key = hashlib.pbkdf2_hmac("sha256", f"{school_code}:{password}".encode(), salt, 600_000)
    payload = as_json({"classes": list(groups.values())}).encode()
    ciphertext = AESGCM(key).encrypt(iv, payload, CONTEXT)
    envelope = as_json({"version": 1, "salt": encode(salt), "iv": encode(iv), "ciphertext": encode(ciphertext)})
    output.mkdir(parents=True, exist_ok=True)
    for filename, content in (
        ("staff.json", envelope),
        ("offline.js", f"globalThis.adabStaffEnvelope = {envelope.strip()};\n"),
    ):
        temporary = output / (filename + ".tmp")
        temporary.write_text(content, encoding="utf-8", newline="\n")
        temporary.replace(output / filename)
    flagged = sum(grade == INVALID for *_, grades in students for _, grade in grades)
    print(f"Built {len(students)} reports in {len(groups)} classes. Pending grades: {flagged}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--school-code", required=True)
    parser.add_argument("--password-file", type=Path, required=True)
    args = parser.parse_args()
    if not args.password_file.exists():
        args.password_file.parent.mkdir(parents=True, exist_ok=True)
        with args.password_file.open("x", encoding="utf-8") as handle:
            handle.write(secrets.token_urlsafe(24) + "\n")
    build_staff(args.source, args.output, args.school_code, args.password_file.read_text(encoding="utf-8").strip())


if __name__ == "__main__":
    main()
