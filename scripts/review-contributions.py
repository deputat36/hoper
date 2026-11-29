#!/usr/bin/env python3
import argparse
import csv
import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit


STATUS_LABELS = {
    "new": "Новое",
    "needs-source": "Нужно подтверждение",
    "accepted": "Принято",
    "rejected": "Отклонено",
    "published": "Опубликовано",
}
CSV_COLUMNS = ("ID", "Время создания", "Предложение для редакции")
SITE_HOST = "prikhoperye.tosborisoglebsk.ru"
SCHEMA = """
CREATE TABLE IF NOT EXISTS submissions (
    response_id TEXT PRIMARY KEY NOT NULL,
    submitted_at TEXT NOT NULL,
    answer TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS decisions (
    decision_id INTEGER PRIMARY KEY,
    response_id TEXT NOT NULL REFERENCES submissions(response_id),
    decided_at TEXT NOT NULL,
    previous_status TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL,
    reference_url TEXT
);
CREATE INDEX IF NOT EXISTS decisions_by_submission ON decisions(response_id);
"""


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def open_journal(path, create):
    path = path.expanduser().resolve()
    repository = Path(__file__).resolve().parents[1]
    if path.is_relative_to(repository):
        raise ValueError("Журнал редакции должен находиться за пределами репозитория.")
    if create:
        try:
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            pass
        else:
            os.close(descriptor)
    return sqlite3.connect(path.as_uri() + "?mode=rw", uri=True)


def import_responses(db, file):
    added = existing = 0
    imported_at = now()
    db.execute("BEGIN IMMEDIATE")
    with file.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        fields = reader.fieldnames or []
        if not all(field in fields for field in CSV_COLUMNS) or len(fields) != len(set(fields)):
            raise ValueError("Ожидается CSV из таблицы ответов Яндекс Формы редакции.")
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f"CSV содержит неполную строку данных около строки {reader.line_num}.")
            response_id, submitted_at, answer = (row[field] for field in CSV_COLUMNS)
            response_id, submitted_at = response_id.strip(), submitted_at.strip()
            if not response_id or not submitted_at or not answer.strip():
                raise ValueError(f"Заполните ID, время и текст ответа около строки {reader.line_num}.")
            saved = db.execute(
                "SELECT submitted_at, answer FROM submissions WHERE response_id = ?", (response_id,)
            ).fetchone()
            if saved is None:
                db.execute(
                    "INSERT INTO submissions(response_id, submitted_at, answer, updated_at) VALUES (?, ?, ?, ?)",
                    (response_id, submitted_at, answer, imported_at),
                )
                added += 1
            elif (saved["submitted_at"], saved["answer"]) == (submitted_at, answer):
                existing += 1
            else:
                raise ValueError(
                    f"Ответ около строки {reader.line_num} отличается от сохранённого ответа с тем же ID."
                )
    return {"добавлено": added, "уже в журнале": existing}


def list_responses(db, status):
    rows = db.execute(
        """
        SELECT response_id, submitted_at, status, substr(answer, 1, 160) AS preview
        FROM submissions
        WHERE (? IS NULL OR status = ?)
        ORDER BY submitted_at, response_id
        """,
        (status, status),
    )
    return [dict(row, status_label=STATUS_LABELS[row["status"]]) for row in rows]


def get_response(db, response_id):
    row = db.execute("SELECT * FROM submissions WHERE response_id = ?", (response_id,)).fetchone()
    if row is None:
        raise ValueError("Ответ с таким ID отсутствует в журнале.")
    return row


def show_response(db, response_id):
    db.execute("BEGIN")
    row = get_response(db, response_id)
    history = db.execute(
        """
        SELECT decided_at, previous_status, status, note, reference_url
        FROM decisions WHERE response_id = ? ORDER BY decision_id
        """,
        (response_id,),
    )
    return dict(row, status_label=STATUS_LABELS[row["status"]], history=[dict(item) for item in history])


def decide(db, response_id, new_status, note, reference):
    note = note.strip()
    if not note:
        raise ValueError("Кратко укажите основание редакционного решения.")
    db.execute("BEGIN IMMEDIATE")
    current_status = get_response(db, response_id)["status"]
    if new_status == "published":
        if current_status not in ("accepted", "published"):
            raise ValueError("До отметки о публикации примите предложение.")
        url = urlsplit(reference or "")
        if url.scheme != "https" or url.netloc != SITE_HOST or not url.path.startswith("/"):
            raise ValueError("Для отметки о публикации укажите ссылку на страницу «Прихопёрья».")
    decided_at = now()
    db.execute(
        "UPDATE submissions SET status = ?, updated_at = ? WHERE response_id = ?",
        (new_status, decided_at, response_id),
    )
    db.execute(
        """
        INSERT INTO decisions(response_id, decided_at, previous_status, status, note, reference_url)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (response_id, decided_at, current_status, new_status, note, reference),
    )
    return {"response_id": response_id, "status": new_status, "status_label": STATUS_LABELS[new_status]}


def main():
    parser = argparse.ArgumentParser(description="Закрытый журнал предложений для путеводителя «Прихопёрье».")
    parser.add_argument("--db", required=True, type=Path, metavar="FILE", help="путь к закрытому журналу SQLite")
    actions = parser.add_subparsers(dest="command", required=True)
    csv_import = actions.add_parser("import", help="добавить ответы из CSV Яндекс Формы")
    csv_import.add_argument("file", type=Path)
    listing = actions.add_parser("list", help="показать очередь")
    listing.add_argument("--status", choices=STATUS_LABELS)
    show = actions.add_parser("show", help="показать ответ и историю решений")
    show.add_argument("response_id")
    decision = actions.add_parser("decide", help="записать редакционное решение")
    decision.add_argument("response_id")
    decision.add_argument("status", choices=STATUS_LABELS)
    decision.add_argument("--note", required=True, help="основание решения")
    decision.add_argument("--reference", help="ссылка на источник или опубликованную страницу")
    args = parser.parse_args()

    try:
        with closing(open_journal(args.db, create=args.command == "import")) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            if args.command == "import":
                db.executescript(SCHEMA)
            with db:
                if args.command == "import":
                    result = import_responses(db, args.file)
                elif args.command == "list":
                    result = list_responses(db, args.status)
                elif args.command == "show":
                    result = show_response(db, args.response_id)
                else:
                    result = decide(db, args.response_id, args.status, args.note, args.reference)
    except (OSError, ValueError, sqlite3.Error, csv.Error) as error:
        parser.exit(1, f"Журнал предложений — {error}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
