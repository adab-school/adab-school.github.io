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
    from .weighted_workbooks import read_weighted_classes
else:
    from assessment import INVALID, calculate
    from build_data import CLASSES, as_json, encode, normalized_name, read_students
    from weighted_workbooks import read_weighted_classes

CONTEXT = b"adab:staff:v1"
GRADE_TEN_REFRESH = {
    "10-humanities": ("دهم انسانی (1).xlsx", {"O24": (97, 9.75)}),
    "10-science-1": ("دهم تجربی 1.xlsx", {}),
    "10-science-2": ("دهم تجربی2 (1).xlsx", {}),
    "10-math-1": ("دهم ریاضی 1 (1).xlsx", {}),
    "10-math-2": ("دهم ریاضی 2 (1).xlsx", {}),
    "10-math-3": ("دهم ریاضی سه 7 آذر.xlsx", {"K26": (36.57692307692308, 17)}),
}


GRADE_TWELVE = (
    ("12-science-1", "دوازدهم تجربی ۱", "دوازدهم تجربی 1.xlsx"),
    ("12-science-2", "دوازدهم تجربی ۲", "دوازدهم تجربی دو.xlsx"),
    ("12-math-1", "دوازدهم ریاضی ۱", "دوازدهم ریاضی یک.xlsx"),
    ("12-math-2", "دوازدهم ریاضی ۲", "دوازدهم ریاضی دو.xlsx"),
    ("12-math-3", "دوازدهم ریاضی ۳", "دوازدهم ریاضی سه.xlsx"),
)


def build_staff(source, output, school_code, password, grade_ten_refresh=None, weighted_source=None, grade_twelve=None):
    if not re.fullmatch(r"[0-9]{8}", school_code) or len(password) < 24:
        raise ValueError("Expected an eight-digit school code and a generated password.")
    students = []
    refreshed = GRADE_TEN_REFRESH if grade_ten_refresh else {}
    weighted = read_weighted_classes(weighted_source, source, CLASSES) if weighted_source else {}
    classes = CLASSES
    if grade_twelve:
        if not weighted_source:
            raise ValueError("Grade twelve requires weighted inputs for all classes.")
        weighted.update(read_weighted_classes(grade_twelve, source, GRADE_TWELVE, match_filenames=True))
        classes += GRADE_TWELVE
    for class_id, _, original in classes:
        if weighted:
            rows = weighted[class_id][0]
        elif class_id in refreshed:
            filename, corrections = refreshed[class_id]
            rows = read_students(grade_ten_refresh / filename, corrections)
        else:
            rows = read_students(source / original, absence_marker=97 if class_id == "11-math-1" else None)
        students.extend((class_id, *student) for student in rows)
    excluded = weighted or refreshed
    units = {class_id: weights for class_id, (_, weights) in weighted.items()}
    results = calculate(students, normalized_name, exclude_conduct=excluded, course_units=units or None)
    groups = {class_id: {"id": class_id, "label": label, "students": [],
                         "conductExcludedFromAverage": class_id in excluded}
              for class_id, label, _ in classes}
    for class_id, row, given, family, grades in students:
        if weighted and "courseUnits" not in groups[class_id]:
            groups[class_id]["courseUnits"] = {label: units[class_id][normalized_name(label)] for label, _ in grades}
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
    parser.add_argument("--grade-ten-refresh", type=Path)
    parser.add_argument("--weighted-source", type=Path)
    parser.add_argument("--grade-twelve", type=Path)
    args = parser.parse_args()
    if not args.password_file.exists():
        args.password_file.parent.mkdir(parents=True, exist_ok=True)
        with args.password_file.open("x", encoding="utf-8") as handle:
            handle.write(secrets.token_urlsafe(24) + "\n")
    build_staff(args.source, args.output, args.school_code, args.password_file.read_text(encoding="utf-8").strip(),
                args.grade_ten_refresh, args.weighted_source, args.grade_twelve)


if __name__ == "__main__":
    main()
