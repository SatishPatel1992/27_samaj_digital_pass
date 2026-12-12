"""Create directory tables and load every member from the form export.

Writes into the database named by DB_NAME in .env (samaj_digital_pass).
Event registration tables are left unchanged. Re-running replaces only
directory_families and directory_members.
"""

import datetime
import importlib.util
import os
import subprocess
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location(
    "build_directory", Path(__file__).resolve().parent / "build-directory.py"
)
directory = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(directory)

DEFAULT_XLSX = Path(
    r"C:\Users\admin\Downloads\Copy of 27 Samaj Ahm Member Directory Form (Responses).xlsx"
)
MYSQL_CLIENTS = [
    Path(r"C:\xampp\mysql\bin\mysql.exe"),
    Path(r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe"),
]

DDL = """
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;
DROP TABLE IF EXISTS directory_members;
DROP TABLE IF EXISTS directory_families;
SET FOREIGN_KEY_CHECKS=1;
CREATE TABLE directory_families (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 sheet_row INT UNSIGNED NULL,
 village VARCHAR(100) NOT NULL,
 head_name VARCHAR(200) NOT NULL,
 mobile VARCHAR(100) NULL,
 address VARCHAR(400) NULL,
 occupation VARCHAR(400) NULL,
 education VARCHAR(255) NULL,
 date_of_birth DATE NULL,
 dob_text VARCHAR(40) NULL,
 marital_status VARCHAR(40) NULL,
 photo_id VARCHAR(128) NULL,
 photo_url VARCHAR(500) NULL,
 submitted_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY idx_directory_family_village(village),
 KEY idx_directory_family_head(head_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE directory_members (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 family_id BIGINT UNSIGNED NOT NULL,
 member_order TINYINT UNSIGNED NOT NULL,
 is_head TINYINT(1) NOT NULL DEFAULT 0,
 full_name VARCHAR(200) NOT NULL,
 relation_en VARCHAR(80) NULL,
 relation_gu VARCHAR(80) NULL,
 mobile VARCHAR(100) NULL,
 date_of_birth DATE NULL,
 dob_text VARCHAR(40) NULL,
 marital_status VARCHAR(40) NULL,
 education VARCHAR(255) NULL,
 occupation VARCHAR(400) NULL,
 KEY idx_directory_member_family(family_id),
 KEY idx_directory_member_name(full_name),
 CONSTRAINT fk_directory_member_family FOREIGN KEY(family_id) REFERENCES directory_families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
"""


def read_env():
    env = {}
    for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.strip().startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def sql_value(value):
    if value is None or value == "":
        return "NULL"
    text = str(value).replace("\\", "\\\\").replace("'", "''")
    return "'" + text + "'"


def submitted_at(value):
    if isinstance(value, datetime.datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    return ""


def person(name, relation_en, relation_gu, mobile, dob, marital, job, education, is_head):
    iso, raw = directory.parse_dob(dob)
    return {
        "name": directory.clean(name),
        "relation_en": "Self" if is_head else directory.clean(relation_en),
        "relation_gu": relation_gu,
        "mobile": directory.clean(mobile),
        "dob": iso,
        "dob_text": raw,
        "marital": directory.clean(marital),
        "job": directory.clean(job),
        "education": directory.clean(education),
        "is_head": is_head,
    }


def load_rows(xlsx_path):
    workbook = openpyxl.load_workbook(xlsx_path, data_only=True, read_only=True)
    sheet = workbook.active
    rows = sheet.iter_rows(values_only=True)
    headers = [directory.clean(cell) for cell in next(rows)]
    if headers[1] != "1. Full Name (Family Head)" or headers[9] != "9. Upload Photo (Family Head)":
        raise SystemExit("The spreadsheet columns do not match the directory form export.")

    families = []
    for sheet_row, raw in enumerate(rows, start=2):
        row = tuple(raw) + (None,) * (75 - len(raw))
        head = directory.clean(row[1])
        village = directory.clean(row[3])
        if not head or not village:
            continue
        members = [
            person(head, "Self", "પોતે", row[2], row[5], row[6], row[7], row[8], True)
        ]
        for slot in directory.MEMBER_SLOTS:
            member_name = directory.clean(row[slot["name"]])
            if not member_name:
                continue
            mobile_index = 69 if slot["name"] == 67 else slot["name"] + 2
            members.append(
                person(
                    member_name,
                    row[slot["relation"]],
                    directory.translate(row[slot["relation"]], directory.RELATIONS),
                    row[mobile_index],
                    row[slot["dob"]],
                    row[slot["marital"]],
                    row[slot["job"]],
                    row[slot["education"]],
                    False,
                )
            )
        head_dob, head_dob_text = directory.parse_dob(row[5])
        families.append(
            {
                "sheet_row": sheet_row,
                "village": village,
                "head": head,
                "mobile": directory.clean(row[2]),
                "address": directory.clean(row[4]),
                "occupation": directory.clean(row[7]),
                "education": directory.clean(row[8]),
                "dob": head_dob,
                "dob_text": head_dob_text,
                "marital": directory.clean(row[6]),
                "photo_id": directory.photo_id(row[9]),
                "photo_url": directory.clean(row[9]),
                "submitted_at": submitted_at(row[0]),
                "members": members,
            }
        )
    families.sort(key=lambda family: (family["village"].casefold(), family["head"].casefold(), family["sheet_row"]))
    return families


def insert_sql(families):
    family_rows = []
    member_rows = []
    for family_id, family in enumerate(families, start=1):
        family_rows.append(
            "("
            + ",".join(
                [
                    str(family_id),
                    str(family["sheet_row"]),
                    sql_value(family["village"]),
                    sql_value(family["head"]),
                    sql_value(family["mobile"]),
                    sql_value(family["address"]),
                    sql_value(family["occupation"]),
                    sql_value(family["education"]),
                    sql_value(family["dob"]),
                    sql_value(family["dob_text"]),
                    sql_value(family["marital"]),
                    sql_value(family["photo_id"]),
                    sql_value(family["photo_url"]),
                    sql_value(family["submitted_at"]),
                ]
            )
            + ")"
        )
        for order, member in enumerate(family["members"], start=1):
            member_rows.append(
                "("
                + ",".join(
                    [
                        str(family_id),
                        str(order),
                        "1" if member["is_head"] else "0",
                        sql_value(member["name"]),
                        sql_value(member["relation_en"]),
                        sql_value(member["relation_gu"]),
                        sql_value(member["mobile"]),
                        sql_value(member["dob"]),
                        sql_value(member["dob_text"]),
                        sql_value(member["marital"]),
                        sql_value(member["education"]),
                        sql_value(member["job"]),
                    ]
                )
                + ")"
            )

    chunks = [DDL]
    chunks.append(
        "INSERT INTO directory_families (id,sheet_row,village,head_name,mobile,address,occupation,education,date_of_birth,dob_text,marital_status,photo_id,photo_url,submitted_at) VALUES\n"
        + ",\n".join(family_rows)
        + ";"
    )
    for start in range(0, len(member_rows), 400):
        batch = member_rows[start : start + 400]
        chunks.append(
            "INSERT INTO directory_members (family_id,member_order,is_head,full_name,relation_en,relation_gu,mobile,date_of_birth,dob_text,marital_status,education,occupation) VALUES\n"
            + ",\n".join(batch)
            + ";"
        )
    return "\n".join(chunks)


def mysql_client():
    for path in MYSQL_CLIENTS:
        if path.exists():
            return path
    return "mysql"


def main():
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_XLSX
    env = read_env()
    families = load_rows(source)
    sql = insert_sql(families)
    command = [
        str(mysql_client()),
        "-u",
        env.get("DB_USER", "root"),
        "-h",
        env.get("DB_HOST", "127.0.0.1"),
        "-P",
        env.get("DB_PORT", "3306"),
        "--default-character-set=utf8mb4",
        env["DB_NAME"],
    ]
    run_env = os.environ.copy()
    if env.get("DB_PASSWORD"):
        run_env["MYSQL_PWD"] = env["DB_PASSWORD"]
    result = subprocess.run(command, input=sql.encode("utf-8"), capture_output=True, env=run_env)
    if result.returncode != 0:
        sys.stderr.write(result.stderr.decode("utf-8", errors="replace"))
        raise SystemExit(result.returncode)
    members = sum(len(family["members"]) for family in families)
    photos = sum(1 for family in families if family["photo_id"])
    print(f"Loaded {len(families)} families and {members} members into {env['DB_NAME']} ({photos} photos).")


if __name__ == "__main__":
    main()
