"""Read the school's paired continuous/final grade template."""

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

if __package__:
    from .build_data import DIGITS, cell_text, clean_grade, normalized_name
else:
    from build_data import DIGITS, cell_text, clean_grade, normalized_name


def class_key(value):
    return normalized_name(cell_text(value)).translate(DIGITS)


def known_logic_correction(source):
    path = source / "دهم های جدید با انضباط" / "دهم انسانی (1).xlsx"
    if not path.is_file():
        return None
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        sheet = workbook["برگه کلاسی"]
        first, last, grade = (sheet[cell].value for cell in ("C14", "D14", "N14"))
        value = clean_grade(grade)
        if isinstance(value, (int, float)):
            return class_key(first), class_key(last), value
        return None
    finally:
        workbook.close()


def read_weighted_classes(folder, source, expected, *, match_filenames=False):
    known_classes = {class_key(label): class_id for class_id, label, _ in expected}
    file_classes = {filename: class_id for class_id, _, filename in expected}
    classes = {}
    correction = known_logic_correction(source)
    for file in sorted(folder.glob("*.xlsx")):
        if file.name.startswith("~$"):
            continue
        workbook = load_workbook(file, read_only=True, data_only=True)
        try:
            title = workbook["ورود اطلاعات"]["C5"].value
            class_id = file_classes.get(file.name) if match_filenames else known_classes.get(class_key(title))
            if class_id is None or class_id in classes:
                raise ValueError(f"Unexpected or duplicate class: {file.name}")
            rows = iter(workbook["ورود نمرات"].values)
            labels, units, kinds = next(rows), next(rows), next(rows)
            columns = []
            weights = {}
            for column, kind in enumerate(kinds):
                if kind != "مستمر" or units[column] in (None, 0):
                    continue
                subject = cell_text(labels[column])
                unit = units[column]
                key = normalized_name(subject)
                if match_filenames and key == "زبان" and key in weights:
                    continue
                if not subject or key in weights or not isinstance(unit, (int, float)) or unit <= 0 or kinds[column + 1] != "پایانی":
                    raise ValueError(f"Invalid weighted subject at {file.name}/{get_column_letter(column + 1)}")
                weights[key] = unit
                columns.append((column, subject))
            if not columns:
                raise ValueError(f"No weighted subjects for {title}")
            students = []
            for row_number, row in enumerate(rows, 1):
                given, family = map(cell_text, row[:2])
                if not given and not family:
                    continue
                if not given or not family:
                    raise ValueError(f"Incomplete student name in {file.name}, row {row_number + 3}")
                grades = []
                for column, subject in columns:
                    raw = row[column]
                    if raw == 97 or cell_text(raw).translate(DIGITS) == "97":
                        raw = "غ"
                    elif not cell_text(raw) and subject in {"تربیت بدنی", "انضباط"}:
                        final = row[column + 1]
                        if final != 97 and cell_text(final).translate(DIGITS) != "97":
                            raw = final
                    if subject == "انضباط" and isinstance(raw, str):
                        raw = raw.replace("/", ".")
                    if class_id == "10-humanities" and subject == "منطق" and raw == 1275 and correction:
                        if (class_key(given), class_key(family)) == correction[:2]:
                            raw = correction[2]
                    grades.append((subject, clean_grade(raw)))
                students.append((row_number, given, family, grades))
            classes[class_id] = (students, weights)
        finally:
            workbook.close()
    if set(classes) != set(known_classes.values()):
        raise ValueError("The weighted inputs do not cover the expected class list.")
    return classes
