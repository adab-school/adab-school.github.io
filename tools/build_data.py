"""Build static report files from the source workbooks or a fictional demo."""

import argparse
import base64
import hashlib
import json
import math
import re
import secrets
import shutil
import unicodedata
from getpass import getpass
from pathlib import Path
from tempfile import TemporaryDirectory

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

if __package__:
    from .assessment import INVALID, calculate
else:
    from assessment import INVALID, calculate

CLASSES = (
    ("10-humanities", "دهم انسانی", "دهم انسانی.xlsx"),
    ("10-science-1", "دهم تجربی ۱", "دهم تجربی 1.xlsx"),
    ("10-science-2", "دهم تجربی ۲", "دهم تجربی2.xlsx"),
    ("10-math-1", "دهم ریاضی ۱", "دهم ریاضی 1.xlsx"),
    ("10-math-2", "دهم ریاضی ۲", "دهم ریاضی 2.xlsx"),
    ("10-math-3", "دهم ریاضی ۳", "دهم ریاضی 3.xlsx"),
    ("11-science-1", "یازدهم تجربی ۱", "یازدهم تجربی 1 (2).xlsx"),
    ("11-science-2", "یازدهم تجربی ۲", "یازدهم تجربی 2 (2).xlsx"),
    ("11-math-1", "یازدهم ریاضی ۱", "یازدهم ریاضی 1 (2).xlsx"),
    ("11-math-2", "یازدهم ریاضی ۲", "یازدهم ریاضی 2 (2).xlsx"),
    ("11-math-3", "یازدهم ریاضی ۳", "یازدهم ریاضی 3 (2).xlsx"),
    ("11-math-4", "یازدهم ریاضی ۴", "یازدهم ریاضی 4 (2).xlsx"),
)
NAME_NOISE = re.compile(
    r"[\t-\r \u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f\u2060\u3000\ufeff\u0640\u064b-\u065f\u0670\u2010-\u2014-]"
)
NAME_LETTERS = str.maketrans("يىك", "ییک")
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def normalized_name(text):
    return NAME_NOISE.sub("", unicodedata.normalize("NFKC", text).lower().translate(NAME_LETTERS))


def cell_text(value):
    return "" if value is None else str(value).strip()


def clean_grade(value):
    if value is None:
        return None
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if not math.isfinite(value):
            raise ValueError("Non-finite grade")
        return value if 0 <= value <= 20 else INVALID
    text = cell_text(value)
    number = text.translate(DIGITS).replace("٫", ".")
    if number == "19..5":
        number = "19.5"
    if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", number):
        return clean_grade(float(number) if "." in number else int(number))
    return text if text == "غ" else INVALID if text else None


def read_students(path, corrections=None, absence_marker=None):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = iter(workbook["برگه کلاسی"].values)
        next(rows)
        header = next(rows)
        if normalized_name(cell_text(header[1])) != "ردیف":
            raise ValueError(f"Expected row-number column in {path.name}")
        subjects = [(column, "انضباط" if normalized_name(cell_text(value)) in {"انضباط", "انظباط"} else cell_text(value))
                    for column, value in enumerate(header[4:], 4) if cell_text(value)]
        if not subjects:
            raise ValueError(f"No subject columns in {path.name}")
        seen = set()
        for sheet_row, values in enumerate(rows, 3):
            given, surname = map(cell_text, values[2:4])
            if not given and not surname:
                continue
            row_string = cell_text(values[1]).translate(DIGITS)
            if not row_string and not surname and normalized_name(given) == "مبحثتدریسشده":
                continue
            if not re.fullmatch(r"0*[1-9][0-9]{0,3}", row_string) or not normalized_name(given) or not surname:
                raise ValueError(f"Incomplete student entry in {path.name}")
            row = int(row_string)
            if row in seen:
                raise ValueError(f"Duplicate student row {row} in {path.name}")
            seen.add(row)
            grades = []
            for column, subject in subjects:
                raw = values[column]
                cell = f"{get_column_letter(column + 1)}{sheet_row}"
                if corrections and cell in corrections:
                    recorded, corrected = corrections[cell]
                    if raw == recorded:
                        raw = corrected
                if absence_marker is not None and (
                    raw == absence_marker or cell_text(raw).translate(DIGITS) == str(absence_marker)
                ):
                    raw = "غ"
                if subject == "انضباط" and isinstance(raw, str):
                    raw = raw.replace("/", ".")
                grades.append((subject, clean_grade(raw)))
            yield row, given, surname, grades
    finally:
        workbook.close()


def encode(value):
    return base64.b64encode(value).decode("ascii")


def as_json(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"


def write_offline_bundle(source, output):
    files = [source / "classes.json", *(source / "records").glob("*.json")]
    offline_data = {
        path.relative_to(source).as_posix(): json.loads(path.read_text(encoding="utf-8"))
        for path in files
    }
    output.write_text(f"globalThis.adabOffline = {as_json(offline_data).strip()};\n", encoding="utf-8", newline="\n")


def write_report(directory, school_code, class_id, row, given, surname, grades, statistics):
    record_id = hashlib.sha256(f"adab:v1:{school_code}:{class_id}:{row}".encode()).hexdigest()
    name = normalized_name(given)
    salt = secrets.token_bytes(16)
    iv = secrets.token_bytes(12)
    key = hashlib.pbkdf2_hmac("sha256", name.encode(), salt, 600_000)
    plaintext = as_json({"student": f"{given} {surname}", "grades": grades, "statistics": statistics}).encode()
    ciphertext = AESGCM(key).encrypt(iv, plaintext, record_id.encode())
    record = {"hint": name[0], "salt": encode(salt), "iv": encode(iv), "ciphertext": encode(ciphertext)}
    (directory / "records" / f"{record_id}.json").write_text(as_json(record), encoding="utf-8", newline="\n")


def build(source, output, code, demo):
    if output.exists():
        raise FileExistsError(f"{output} already exists. Choose a fresh output directory.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as staging:
        directory = Path(staging) / "data"
        (directory / "records").mkdir(parents=True)
        catalogue = [{"id": class_id, "label": label} for class_id, label, _ in CLASSES]
        students = []
        for index, (class_id, _, filename) in enumerate(CLASSES):
            if demo:
                rows = [
                    (23, "امیر حسین", "نمونه",
                     [("ریاضی", 19.5), ("فیزیک", 18), ("فارسی", 0), ("زبان", "غ"), ("نگارش", None)]),
                    (24, "علی", "نمونه",
                     [("ریاضی", 10 + index), ("فیزیک", 13), ("فارسی", 17), ("زبان", 18), ("نگارش", 17)]),
                    (25, "محمد", "نمونه",
                     [("ریاضی", 15), ("فیزیک", 14 + index / 2), ("فارسی", 16), ("زبان", 17), ("نگارش", 20)]),
                ]
            else:
                rows = read_students(source / filename)
            students.extend((class_id, *row) for row in rows)
        results = calculate(students, normalized_name)
        for class_id, row, given, surname, grades in students:
            write_report(directory, code, class_id, row, given, surname, grades, results[class_id, row])
        (directory / "classes.json").write_text(
            as_json({"demo": demo, "classes": catalogue}), encoding="utf-8", newline="\n"
        )
        if demo:
            write_offline_bundle(directory, directory / "offline.js")
        shutil.copytree(directory, output)
    print(f"Prepared {len(students)} reports across {len(catalogue)} classes.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--demo", action="store_true")
    args = parser.parse_args()
    code = "12345678" if args.demo else getpass("School code: ").strip().translate(DIGITS)
    if not re.fullmatch("[0-9]{8}", code):
        parser.error("School code must contain exactly eight digits.")
    build(args.source, args.output.resolve(), code, args.demo)


if __name__ == "__main__":
    main()
