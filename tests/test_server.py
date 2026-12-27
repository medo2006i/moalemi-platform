"""Focused unit coverage for SQLite snapshot validation and preservation."""
# قاعدة الذاكرة تجعل الاختبارات مستقلة عن classroom.sqlite3 الخاص بالمستخدم.
import sqlite3
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE students(id TEXT PRIMARY KEY,name TEXT NOT NULL,age INTEGER,phone TEXT,health TEXT,stars INTEGER NOT NULL DEFAULT 0,color TEXT,history_json TEXT NOT NULL DEFAULT '[]');
CREATE TABLE classes(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE enrollments(class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,PRIMARY KEY(class_id,student_id));
CREATE TABLE assessments(id TEXT NOT NULL,student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,title TEXT NOT NULL,type TEXT NOT NULL,subject TEXT NOT NULL,score REAL NOT NULL,max_points REAL NOT NULL,date TEXT NOT NULL,PRIMARY KEY(id,student_id));
CREATE TABLE attendance(id INTEGER PRIMARY KEY AUTOINCREMENT,student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,date TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')),UNIQUE(student_id,date));
CREATE TABLE notes(id TEXT NOT NULL,student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,text TEXT NOT NULL,date TEXT NOT NULL,created INTEGER,PRIMARY KEY(id,student_id));
CREATE TABLE app_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
INSERT INTO app_meta VALUES('revision','0');
"""


class SnapshotValidationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    def tearDown(self):
        self.db.close()

    def test_valid_snapshot_round_trips_all_record_types(self):
        payload = {
            "students": [{
                "id": 1, "name": "ليلى", "age": 12, "stars": 2,
                "assessments": [{"id": "a1", "title": "اختبار", "type": "اختبار", "subject": "رياضيات", "score": 8, "max": 10, "date": "2026-12-20"}],
                "attendance": [{"date": "2026-12-20", "status": "late"}],
                "notes": [{"id": "n1", "text": "ملاحظة", "date": "2026-12-20"}],
                "history": [],
            }],
            "classes": [{"id": "c1", "name": "السابع أ", "students": [1]}],
        }
        with self.db:
            server.write_state(self.db, payload)
        result = server.read_state(self.db)
        self.assertEqual(result["students"][0]["assessments"][0]["score"], 8)
        self.assertEqual(result["students"][0]["attendance"][0]["status"], "late")
        self.assertEqual(result["students"][0]["notes"][0]["text"], "ملاحظة")
        self.assertEqual(result["classes"][0]["students"], [1])

    def test_score_above_maximum_is_rejected_without_deleting_existing_records(self):
        with self.db:
            self.db.execute("INSERT INTO students(id,name) VALUES('saved','محفوظ')")
        payload = {"students": [{"id": "bad", "name": "خطأ", "assessments": [{"score": 11, "max": 10, "date": "2026-12-20"}]}], "classes": []}
        with self.assertRaises(ValueError):
            with self.db:
                server.write_state(self.db, payload)
        self.assertIsNotNone(self.db.execute("SELECT 1 FROM students WHERE id='saved'").fetchone())

    def test_invalid_date_and_attendance_status_are_rejected(self):
        cases = [
            {"students": [{"id": "s1", "name": "طالب", "assessments": [{"score": 1, "max": 2, "date": "not-a-date"}]}], "classes": []},
            {"students": [{"id": "s1", "name": "طالب", "attendance": [{"date": "2026-12-20", "status": "unknown"}]}], "classes": []},
        ]
        for payload in cases:
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                server.write_state(self.db, payload)


if __name__ == "__main__":
    unittest.main()
