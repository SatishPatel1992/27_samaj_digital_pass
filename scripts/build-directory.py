"""Build public/data/directory.json from the member directory form export.

Mobile numbers are collected in the sheet but are not written into the
public directory. The printed directory layout does not include them.
"""

import datetime
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_XLSX = Path(
    r"C:\Users\admin\Downloads\Copy of 27 Samaj Ahm Member Directory Form (Responses).xlsx"
)
OUT = ROOT / "public" / "data" / "directory.json"

RELATIONS = {
    "spouse": "જીવનસાથી",
    "son": "પુત્ર",
    "daughter": "પુત્રી",
    "mother": "માતા",
    "father": "પિતા",
    "daughter-in-law": "પુત્રવધૂ",
    "daughter in law": "પુત્રવધૂ",
    "grand son": "પૌત્ર",
    "grandson": "પૌત્ર",
    "grand daughter": "પૌત્રી",
    "granddaughter": "પૌત્રી",
    "other relative": "અન્ય સંબંધી",
    "son-in-law": "જમાઈ",
    "son in law": "જમાઈ",
    "brother": "ભાઈ",
    "sister": "બહેન",
    "self": "પોતે",
}

MARITAL = {
    "married": "પરિણિત",
    "single": "અવિવાહિત",
    "unmarried": "અવિવાહિત",
    "widowed": "વિધુર/વિધવા",
    "divorced": "છૂટાછેડા",
}

# Members 1-8 are a repeating block. Member 9 was appended out of order
# in the form export: the date sits in the "Date of Birth 10" column.
MEMBER_SLOTS = [
    {"name": 10, "relation": 11, "dob": 13, "marital": 14, "job": 15, "education": 16},
    {"name": 17, "relation": 18, "dob": 20, "marital": 21, "job": 22, "education": 23},
    {"name": 24, "relation": 25, "dob": 27, "marital": 28, "job": 29, "education": 30},
    {"name": 31, "relation": 32, "dob": 34, "marital": 35, "job": 36, "education": 37},
    {"name": 38, "relation": 39, "dob": 41, "marital": 42, "job": 43, "education": 44},
    {"name": 45, "relation": 46, "dob": 48, "marital": 49, "job": 50, "education": 51},
    {"name": 52, "relation": 53, "dob": 55, "marital": 56, "job": 57, "education": 58},
    {"name": 59, "relation": 60, "dob": 62, "marital": 63, "job": 64, "education": 65},
    {"name": 67, "relation": 68, "dob": 70, "marital": 71, "job": 72, "education": 73},
]


def clean(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = str(value).replace("\xa0", " ").replace("\n", " ").strip()
    return re.sub(r"\s+", " ", text)


def translate(value, table):
    text = clean(value)
    if not text:
        return ""
    return table.get(text.casefold(), text)


def parse_dob(value):
    """Return an ISO date when the year is plausible, otherwise raw text."""
    if value is None or value == "":
        return "", ""
    if isinstance(value, datetime.datetime):
        if 1900 <= value.year <= 2027:
            return value.strftime("%Y-%m-%d"), ""
        return "", value.strftime("%d-%m-%Y")
    text = clean(value)
    for fmt in ("%m/%d/%Y", "%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%m/%d/%y"):
        try:
            parsed = datetime.datetime.strptime(text, fmt)
        except ValueError:
            continue
        if 1900 <= parsed.year <= 2027:
            return parsed.strftime("%Y-%m-%d"), ""
        return "", text
    return "", text


def photo_id(value):
    text = clean(value)
    if not text:
        return ""
    match = re.search(r"[?&]id=([A-Za-z0-9_-]{20,})", text) or re.search(
        r"/d/([A-Za-z0-9_-]{20,})", text
    )
    return match.group(1) if match else ""


def member(name, relation, dob, marital, job, education):
    iso, raw = parse_dob(dob)
    return {
        "name": clean(name),
        "relation": relation,
        "dob": iso,
        "dobText": raw,
        "marital": translate(marital, MARITAL),
        "education": clean(education),
        "job": clean(job),
    }


def build(xlsx_path):
    workbook = openpyxl.load_workbook(xlsx_path, data_only=True, read_only=True)
    sheet = workbook.active
    rows = sheet.iter_rows(values_only=True)
    headers = [clean(cell) for cell in next(rows)]
    expected = {
        1: "1. Full Name (Family Head)",
        3: "3. Native Village Name",
        9: "9. Upload Photo (Family Head)",
        10: "Full Name",
        67: "Full Name 9",
    }
    for index, label in expected.items():
        if headers[index] != label:
            raise SystemExit(f"Unexpected column {index}: {headers[index]!r}")

    grouped = defaultdict(list)
    for raw in rows:
        row = tuple(raw) + (None,) * (75 - len(raw))
        head = clean(row[1])
        village = clean(row[3])
        if not head or not village:
            continue
        people = [
            member(head, "પોતે", row[5], row[6], row[7], row[8])
        ]
        for slot in MEMBER_SLOTS:
            person_name = clean(row[slot["name"]])
            if not person_name:
                continue
            people.append(
                member(
                    person_name,
                    translate(row[slot["relation"]], RELATIONS),
                    row[slot["dob"]],
                    row[slot["marital"]],
                    row[slot["job"]],
                    row[slot["education"]],
                )
            )
        grouped[village].append(
            {
                "head": head,
                "address": clean(row[4]),
                "occupation": clean(row[7]),
                "photoId": photo_id(row[9]),
                "members": people,
                "_submitted": row[0].isoformat() if isinstance(row[0], datetime.datetime) else "",
            }
        )

    villages = []
    for name in sorted(grouped, key=lambda item: item.casefold()):
        families = sorted(
            grouped[name],
            key=lambda family: (family["head"].casefold(), family["_submitted"]),
        )
        for family in families:
            family.pop("_submitted", None)
        villages.append({"name": name, "families": families})

    return {
        "updated": datetime.date.today().isoformat(),
        "familyCount": sum(len(village["families"]) for village in villages),
        "villages": villages,
    }


def main():
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_XLSX
    directory = build(source)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(directory, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    photos = sum(
        1
        for village in directory["villages"]
        for family in village["families"]
        if family["photoId"]
    )
    print(
        f"Wrote {OUT} · {len(directory['villages'])} villages · "
        f"{directory['familyCount']} families · {photos} photos"
    )


if __name__ == "__main__":
    main()
