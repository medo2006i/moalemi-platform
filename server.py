"""Local classroom app server with a normalized SQLite database.

Run with: py -3 server.py
No pip packages are required.
"""
from __future__ import annotations

import json
import mimetypes
import os
import sqlite3
import threading
import contextlib
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

# ملفات الواجهة الثابتة منفصلة عن قاعدة البيانات حتى لا تُتاح قاعدة SQLite للتنزيل.
ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
DB_PATH = ROOT / "classroom.sqlite3"
HOST, PORT = "127.0.0.1", int(os.environ.get("MOALEMI_PORT", "8765"))
LOCK = threading.RLock()


def connect():
    # كل طلب يأخذ اتصالاً مستقلاً؛ WAL يسمح للقراءة أثناء عمل كاتب قاعدة البيانات.
    db = sqlite3.connect(DB_PATH, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA busy_timeout = 10000")
    db.execute("PRAGMA journal_mode = WAL")
    return db


def initialize():
    # إنشاء الجداول عند الحاجة وترحيل قيد الحضور القديم من دون إعادة إنشاء بيانات المستخدم.
    backup_database()
    with contextlib.closing(connect()) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS students (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, age INTEGER,
          phone TEXT, health TEXT, stars INTEGER NOT NULL DEFAULT 0,
          color TEXT, history_json TEXT NOT NULL DEFAULT '[]'
        );
        CREATE TABLE IF NOT EXISTS classes (
          id TEXT PRIMARY KEY, name TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS enrollments (
          class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
          student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          PRIMARY KEY(class_id, student_id)
        );
        CREATE TABLE IF NOT EXISTS assessments (
          id TEXT NOT NULL, student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          title TEXT NOT NULL, type TEXT NOT NULL, subject TEXT NOT NULL,
          score REAL NOT NULL, max_points REAL NOT NULL, date TEXT NOT NULL,
          PRIMARY KEY(id, student_id)
        );
        CREATE TABLE IF NOT EXISTS attendance (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          date TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('present','absent')),
          UNIQUE(student_id,date)
        );
        CREATE TABLE IF NOT EXISTS notes (
          id TEXT NOT NULL, student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          text TEXT NOT NULL, date TEXT NOT NULL, created INTEGER,
          PRIMARY KEY(id, student_id)
        );
        CREATE INDEX IF NOT EXISTS assessments_by_date ON assessments(date);
        CREATE INDEX IF NOT EXISTS attendance_by_date ON attendance(date);
        CREATE INDEX IF NOT EXISTS notes_by_date ON notes(date);
        CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        INSERT OR IGNORE INTO app_meta(key,value) VALUES('revision','0');
        """)
        attendance_sql = db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='attendance'").fetchone()[0]
        if "'late'" not in attendance_sql:
            db.executescript("""
            ALTER TABLE attendance RENAME TO attendance_legacy;
            CREATE TABLE attendance (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
              date TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')),
              UNIQUE(student_id,date)
            );
            INSERT INTO attendance(student_id,date,status)
              SELECT student_id,date,status FROM attendance_legacy;
            DROP TABLE attendance_legacy;
            CREATE INDEX IF NOT EXISTS attendance_by_date ON attendance(date);
            """)


def backup_database():
    # نسخة تلقائية واحدة لكل يوم قبل التهيئة أو استبدال لقطة البيانات.
    if not DB_PATH.exists():
        return
    folder = ROOT / "backups"
    folder.mkdir(exist_ok=True)
    return create_backup(folder / (date.today().isoformat() + ".sqlite3"))


def create_backup(target=None):
    # SQLite backup API تنشئ نسخة متسقة حتى عندما يكون التطبيق قيد التشغيل.
    folder = ROOT / "backups"
    folder.mkdir(exist_ok=True)
    target = target or folder / ("manual-" + datetime.now().strftime("%Y%m%d-%H%M%S") + ".sqlite3")
    if not target.exists():
        with contextlib.closing(sqlite3.connect(DB_PATH)) as source, contextlib.closing(sqlite3.connect(target)) as dest:
            source.backup(dest)
    backups = sorted(folder.glob("*.sqlite3"), key=lambda p: p.stat().st_mtime, reverse=True)
    for old in backups[14:]:
        old.unlink()
    return target


def read_state(db):
    # تحويل الجداول المرتبطة إلى لقطة JSON متداخلة تفهمها واجهة المتصفح.
    students = []
    for s in db.execute("SELECT * FROM students ORDER BY name"):
        item = dict(s)
        item["id"] = int(item["id"]) if item["id"].isdigit() else item["id"]
        item["history"] = json.loads(item.pop("history_json") or "[]")
        item["assessments"] = [dict(a) for a in db.execute(
            "SELECT id,title,type,subject,score,max_points AS max,date FROM assessments WHERE student_id=? ORDER BY date DESC,id",
            (str(s["id"]),))]
        item["attendance"] = [dict(a) for a in db.execute(
            "SELECT date,status FROM attendance WHERE student_id=? ORDER BY date DESC", (str(s["id"]),))]
        item["notes"] = [dict(n) for n in db.execute(
            "SELECT id,text,date,created FROM notes WHERE student_id=? ORDER BY date DESC,id DESC",
            (str(s["id"]),))]
        students.append(item)
    classes = []
    for c in db.execute("SELECT id,name FROM classes ORDER BY name"):
        classes.append({"id": c["id"], "name": c["name"], "students": [
            int(r[0]) if r[0].isdigit() else r[0] for r in db.execute(
                "SELECT student_id FROM enrollments WHERE class_id=?", (c["id"],))]})
    revision = int(db.execute("SELECT value FROM app_meta WHERE key='revision'").fetchone()[0])
    return {"ready": bool(students or classes), "revision": revision, "students": students, "classes": classes}


def write_state(db, payload):
    # التحقق من اللقطة ثم إعادة كتابة السجلات المرتبطة داخل معاملة واحدة.
    students = payload.get("students", [])
    classes = payload.get("classes", [])
    if len(students) > 10000 or len(classes) > 500:
        raise ValueError("Too many records")
    seen_students, seen_classes = set(), set()
    for student in students:
        if not isinstance(student, dict) or not str(student.get("id", "")).strip() or not str(student.get("name", "")).strip():
            raise ValueError("Each student needs an id and name")
        if str(student["id"]) in seen_students:
            raise ValueError("Duplicate student id")
        seen_students.add(str(student["id"]))
        if student.get("age") is not None and (not isinstance(student["age"], int) or not 3 <= student["age"] <= 100):
            raise ValueError("Invalid student age")
        if not isinstance(student.get("stars", 0), int) or not 0 <= student.get("stars", 0) <= 5:
            raise ValueError("Invalid star count")
        if not isinstance(student.get("assessments", []), list) or not isinstance(student.get("attendance", []), list) or not isinstance(student.get("notes", []), list):
            raise ValueError("Invalid student records")
        for item in student.get("assessments", []):
            score, maximum = float(item["score"]), float(item.get("max", 100))
            if score < 0 or maximum <= 0 or score > maximum:
                raise ValueError("Assessment score must be between zero and its maximum")
            datetime.strptime(str(item["date"]), "%Y-%m-%d")
        for record in student.get("attendance", []):
            if record.get("status") not in ("present", "absent", "late", "excused"):
                raise ValueError("Invalid attendance status")
            datetime.strptime(str(record["date"]), "%Y-%m-%d")
        for note in student.get("notes", []):
            datetime.strptime(str(note["date"]), "%Y-%m-%d")
    for classroom in classes:
        if not isinstance(classroom, dict) or not str(classroom.get("id", "")).strip() or not str(classroom.get("name", "")).strip():
            raise ValueError("Each class needs an id and name")
        if str(classroom["id"]) in seen_classes:
            raise ValueError("Duplicate class id")
        seen_classes.add(str(classroom["id"]))
        if not isinstance(classroom.get("students", []), list):
            raise ValueError("Invalid class roster")
    db.execute("DELETE FROM notes")
    db.execute("DELETE FROM attendance")
    db.execute("DELETE FROM assessments")
    db.execute("DELETE FROM enrollments")
    db.execute("DELETE FROM students")
    db.execute("DELETE FROM classes")
    for c in classes:
        db.execute("INSERT INTO classes(id,name) VALUES(?,?)", (str(c["id"]), str(c["name"])))
    for s in students:
        sid = str(s["id"])
        db.execute("""INSERT INTO students(id,name,age,phone,health,stars,color,history_json)
          VALUES(?,?,?,?,?,?,?,?)""", (sid, str(s.get("name", "Student")), s.get("age"),
          str(s.get("phone", "")), str(s.get("health", "")), int(s.get("stars", 0)),
          str(s.get("color", "mint")), json.dumps(s.get("history", []), ensure_ascii=False)))
        for assessment in s.get("assessments", []):
            db.execute("""INSERT INTO assessments(id,student_id,title,type,subject,score,max_points,date)
              VALUES(?,?,?,?,?,?,?,?)""", (str(assessment.get("id", "")), sid,
              str(assessment.get("title", "Assessment")), str(assessment.get("type", "Other")),
              str(assessment.get("subject", "General")), float(assessment.get("score", 0)),
              float(assessment.get("max", 100)), str(assessment.get("date", date.today().isoformat()))))
        for record in s.get("attendance", []):
            db.execute("INSERT OR REPLACE INTO attendance(student_id,date,status) VALUES(?,?,?)",
              (sid, str(record["date"]), record.get("status", "present")))
        for note in s.get("notes", []):
            db.execute("INSERT OR REPLACE INTO notes(id,student_id,text,date,created) VALUES(?,?,?,?,?)",
              (str(note.get("id", f"{sid}-{note.get('date','')}-{len(s.get('notes', []))}")), sid,
               str(note.get("text", "")), str(note.get("date", date.today().isoformat())), note.get("created")))
    valid = {str(s["id"]) for s in students}
    for c in classes:
        for sid in c.get("students", []):
            if str(sid) in valid:
                db.execute("INSERT OR IGNORE INTO enrollments(class_id,student_id) VALUES(?,?)",
                           (str(c["id"]), str(sid)))


class Handler(BaseHTTPRequestHandler):
    # حد HTTP المحلي: مسارات API أولاً ثم قائمة محددة من ملفات الواجهة.
    server_version = "Moalemi/1.0"

    def log_message(self, fmt, *args):
        print("[%s] %s" % (self.log_date_time_string(), fmt % args))

    def send_json(self, obj, status=200):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        self.end_headers()
        self.wfile.write(raw)

    def body_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise ValueError("Invalid Content-Length") from exc
        if length < 0:
            raise ValueError("Invalid Content-Length")
        if length > 5_000_000:
            raise OverflowError("Request body exceeds 5 MB")
        return json.loads(self.rfile.read(length) or b"{}")

    def send_security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'")

    def valid_host(self):
        host = (self.headers.get("Host") or "").lower()
        return host in (f"127.0.0.1:{PORT}", f"localhost:{PORT}", "127.0.0.1", "localhost")

    def valid_origin(self):
        origin = self.headers.get("Origin")
        host = (self.headers.get("Host") or "").lower()
        return origin == f"http://{host}" and host in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def _dispatch(self, method):
        if not self.valid_host():
            return self.send_json({"error": "Invalid Host"}, 403)
        if method in ("POST", "PUT", "PATCH", "DELETE") and not self.valid_origin():
            return self.send_json({"error": "Invalid Origin"}, 403)
        try:
            getattr(self, "handle_" + method.lower())()
        except OverflowError as exc:
            self.send_json({"error": str(exc)}, 413)
        except (ValueError, KeyError, TypeError, AttributeError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            self.send_json({"error": str(exc) or "Invalid request"}, 400)
        except Exception:
            self.send_json({"error": "Request failed"}, 400)

    def do_GET(self):
        return self._dispatch("GET")

    def do_PUT(self):
        return self._dispatch("PUT")

    def do_POST(self):
        return self._dispatch("POST")

    def do_PATCH(self):
        return self._dispatch("PATCH")

    def do_DELETE(self):
        return self._dispatch("DELETE")

    def handle_put(self):
        # رقم الإصدار يمنع تبويباً قديماً من الكتابة فوق تعديلات أحدث.
        if urlparse(self.path).path != "/api/state":
            return self.send_json({"error": "not found"}, 404)
        data = self.body_json()
        if not isinstance(data, dict) or not isinstance(data.get("students"), list) or not isinstance(data.get("classes"), list):
            raise ValueError("Invalid state payload")
        if not isinstance(data.get("revision"), int):
            raise ValueError("Missing revision")
        backup_database()
        with LOCK, contextlib.closing(connect()) as db:
            with db:
                current = int(db.execute("SELECT value FROM app_meta WHERE key='revision'").fetchone()[0])
                if data["revision"] != current:
                    return self.send_json({"error": "Data changed in another tab; reload before saving", "revision": current}, 409)
                if not data["students"] and db.execute("SELECT EXISTS(SELECT 1 FROM students) OR EXISTS(SELECT 1 FROM classes)").fetchone()[0]:
                    raise ValueError("Refusing to replace existing data with an empty state")
                write_state(db, data)
                current += 1
                db.execute("UPDATE app_meta SET value=? WHERE key='revision'", (str(current),))
        return self.send_json({"ok": True, "saved": True, "revision": current})

    def handle_get(self):
        # مسارات القراءة: صحة الخادم، لقطة التطبيق، التقويم وقائمة النسخ الاحتياطية.
        path = urlparse(self.path)
        if path.path == "/api/backups":
            folder = ROOT / "backups"
            files = sorted(folder.glob("*.sqlite3"), reverse=True) if folder.exists() else []
            return self.send_json({"backups": [{"name": p.name, "size": p.stat().st_size} for p in files]})
        if path.path == "/api/health":
            with LOCK, contextlib.closing(connect()) as db:
                count = db.execute("SELECT COUNT(*) FROM students").fetchone()[0]
            return self.send_json({"ok": True, "database": "SQLite", "students": count})
        if path.path == "/api/state":
            with LOCK, contextlib.closing(connect()) as db:
                return self.send_json(read_state(db))
        if path.path == "/api/calendar":
            month = parse_qs(path.query).get("month", [date.today().strftime("%Y-%m")])[0]
            with LOCK, contextlib.closing(connect()) as db:
                rows = db.execute("""SELECT a.date,a.title AS label,a.type AS kind,s.name AS student
                  FROM assessments a JOIN students s ON s.id=a.student_id WHERE substr(a.date,1,7)=?
                  UNION ALL
                  SELECT t.date,CASE t.status WHEN 'absent' THEN 'غياب' ELSE 'حضور' END,
                  'attendance',s.name FROM attendance t JOIN students s ON s.id=t.student_id
                  WHERE substr(t.date,1,7)=?
                  UNION ALL
                  SELECT n.date,n.text,'note',s.name FROM notes n JOIN students s ON s.id=n.student_id
                  WHERE substr(n.date,1,7)=? ORDER BY date""", (month, month, month)).fetchall()
            return self.send_json({"month": month, "events": [dict(r) for r in rows]})
        return self.static_file(path.path)

    def handle_post(self):
        # الاستعادة تقبل اسم ملف فقط وتتحقق من بقاء المسار داخل backups/.
        path = urlparse(self.path).path
        if path == "/api/backup":
            target = create_backup()
            return self.send_json({"ok": True, "name": target.name})
        if path == "/api/restore":
            data = self.body_json()
            name = data.get("name") if isinstance(data, dict) else None
            if not isinstance(name, str) or Path(name).name != name or not name.endswith(".sqlite3"):
                raise ValueError("Invalid backup name")
            source_path = (ROOT / "backups" / name).resolve()
            if source_path.parent != (ROOT / "backups").resolve() or not source_path.is_file():
                raise ValueError("Backup not found")
            with LOCK, contextlib.closing(connect()) as target, contextlib.closing(sqlite3.connect(source_path)) as source:
                source.backup(target)
                target.execute("UPDATE app_meta SET value=CAST(value AS INTEGER)+1 WHERE key='revision'")
                target.commit()
            return self.send_json({"ok": True, "restored": name})
        return self.send_json({"error": "not found"}, 404)

    def static_file(self, url_path):
        # لا نحول URL عشوائياً إلى مسار ملفات؛ الملفات المسموحة محددة أدناه.
        if url_path in ("", "/", "/index.html"):
            rel = "index.html"
        elif url_path in ("/app.js", "/styles.css"):
            rel = url_path[1:]
        elif url_path in ("/account.html", "/account.js", "/privacy.html", "/admin.html", "/admin.js", "/admin.css", "/supabase-config.js", "/cloud-storage.js"):
            rel = url_path[1:]
        elif url_path.startswith("/static/"):
            rel = url_path[len("/static/"):]
        else:
            rel = ""
        allowed = {"index.html", "app.js", "styles.css", "account.html", "account.js", "privacy.html", "admin.html", "admin.js", "admin.css", "supabase-config.js", "cloud-storage.js"}
        if rel not in allowed:
            return self.send_json({"error": "not found"}, 404)
        target = (STATIC / rel).resolve()
        if not target.is_file():
            return self.send_json({"error": "not found"}, 404)
        raw = target.read_bytes()
        kind = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if kind.startswith("text/") or kind in ("application/javascript", "application/json"):
            kind += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        self.end_headers()
        self.wfile.write(raw)


if __name__ == "__main__":
    initialize()
    print(f"مُعلّمي يعمل على http://{HOST}:{PORT}")
    print(f"قاعدة البيانات: {DB_PATH}")
    try:
        ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        print("\nتم إيقاف الخادم.")

