"""Calculate course-weighted averages, cohort comparisons and competition ranks."""

from collections import Counter, defaultdict
from fractions import Fraction
from statistics import pstdev

INVALID = "نیازمند بررسی"
LEVELS = {"10": "دهم", "11": "یازدهم", "12": "دوازدهم"}
TRACKS = {"math": "ریاضی", "science": "تجربی", "humanities": "انسانی"}


def score(grade):
    if grade == "غ":
        return Fraction(0)
    if isinstance(grade, (int, float)) and not isinstance(grade, bool):
        return Fraction(str(grade))
    return None


def average(values):
    return sum(values, Fraction()) / len(values) if values else None


def export(value):
    return float(value) if value is not None else None


def norm(values):
    return (average(values), pstdev(values)) if len(values) > 1 else (None, 0)


def standard_score(value, reference):
    center, spread = reference
    return 5000 + 1000 * (float(value - center) / spread) if value is not None and spread else None


def group_ids(class_id):
    level, track, *_ = class_id.split("-")
    return ("class", class_id), ("track", f"{level}-{track}"), ("level", level)


def calculate(students, normalize, exclude_conduct=(), course_units=None):
    def counts_for_average(class_id, lesson):
        return class_id not in exclude_conduct or normalize(lesson) != "انضباط"

    members = defaultdict(list)
    individual = {}
    for class_id, row, _, _, grades in students:
        key = (class_id, row)
        points = [(value, Fraction(str(course_units[class_id][normalize(lesson)])) if course_units else Fraction(1))
                  for lesson, grade in grades
                  if counts_for_average(class_id, lesson) and (value := score(grade)) is not None]
        individual[key] = sum(value * unit for value, unit in points) / sum(unit for _, unit in points) if points else None
        for group in group_ids(class_id):
            members[group].append((key, grades))

    groups = {}
    for group, entries in members.items():
        values = [individual[key] for key, _ in entries if individual[key] is not None]
        positions = {}
        rank = 1
        for value, count in sorted(Counter(values).items(), reverse=True):
            positions[value] = rank
            rank += count
        lessons = defaultdict(list)
        provisional = False
        for (class_id, _), grades in entries:
            for lesson, grade in grades:
                if grade == INVALID and counts_for_average(class_id, lesson):
                    provisional = True
                value = score(grade)
                if value is not None:
                    lessons[normalize(lesson)].append(value)
        groups[group] = {
            "average": export(average(values)),
            "size": len(values),
            "positions": positions,
            "provisional": provisional,
            "lessons": {key: export(average(points)) for key, points in lessons.items()},
        }
        if group[0] == "track":
            groups[group]["norm"] = norm(values)
            groups[group]["lessonNorms"] = {key: norm(points) for key, points in lessons.items()}
        if group[0] == "level" and course_units is not None:
            reference = norm(values)
            groups[group]["norm"] = reference
            groups[group]["maximumStandardScore"] = standard_score(max(values), reference) if values else None

    results = {}
    for class_id, row, _, _, grades in students:
        key = (class_id, row)
        class_key, track_key, level = group_ids(class_id)
        track = track_key[1].split("-")[1]
        value = individual[key]
        comparisons = {}
        for kind, group_id in zip(("class", "track", "level"), (class_key, track_key, level)):
            group = groups[group_id]
            comparisons[kind] = {
                "average": group["average"], "count": group["size"],
                "rank": group["positions"].get(value), "provisional": group["provisional"],
            }
        results[key] = {
            "average": export(value),
            "provisional": any(grade == INVALID and counts_for_average(class_id, lesson) for lesson, grade in grades),
            "trackLabel": f"{LEVELS[level[1]]} {TRACKS[track]}",
            "levelLabel": LEVELS[level[1]],
            "groups": comparisons,
            "standardScore": standard_score(value, groups[level if course_units is not None else track_key]["norm"]),
            "lessonStandardScores": [
                standard_score(score(grade), groups[track_key]["lessonNorms"].get(normalize(lesson), (None, 0)))
                for lesson, grade in grades
            ],
            "lessons": [
                [groups[class_key]["lessons"].get(normalize(lesson)),
                 groups[track_key]["lessons"].get(normalize(lesson))]
                for lesson, _ in grades
            ],
        }
        if course_units is not None:
            results[key]["levelMaximumStandardScore"] = groups[level]["maximumStandardScore"]
    return results
