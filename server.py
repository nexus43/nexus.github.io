
import os
import sqlite3
import secrets
import time
import uuid
import json
import bcrypt

from functools import wraps
from flask import (
    Flask, request, jsonify, session,
    send_from_directory, abort
)

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, "nexus.sqlite3")

SECRET = os.environ.get("NEXUS_SECRET_KEY")

if not SECRET or len(SECRET) < 32:
    raise RuntimeError(
        "Configure NEXUS_SECRET_KEY com pelo menos 32 caracteres."
    )

app = Flask(__name__)

app.config.update(
    SECRET_KEY=SECRET,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SECURE=os.environ.get("NEXUS_HTTPS") == "1",
    SESSION_COOKIE_SAMESITE="Lax",
    PERMANENT_SESSION_LIFETIME=60 * 60 * 8,
    MAX_CONTENT_LENGTH=2 * 1024 * 1024
)


def connect():
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def init_db():
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            files TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id)
                ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS login_attempts (
            ip TEXT NOT NULL,
            email TEXT NOT NULL,
            attempts INTEGER NOT NULL,
            first_attempt INTEGER NOT NULL,
            blocked_until INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(ip, email)
        );
        """)


init_db()


def response_error(message, status=400):
    return jsonify({"error": message}), status


def csrf_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = request.headers.get("X-CSRF-Token", "")
        expected = session.get("csrf_token", "")

        if not expected or not secrets.compare_digest(token, expected):
            return response_error("Verificação de segurança inválida.", 403)

        return fn(*args, **kwargs)
    return wrapper


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not session.get("user_id"):
            return response_error("Faça login primeiro.", 401)
        return fn(*args, **kwargs)
    return wrapper


def get_user():
    with connect() as db:
        return db.execute(
            "SELECT id, name, email FROM users WHERE id = ?",
            (session["user_id"],)
        ).fetchone()


@app.after_request
def security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def home():
    return send_from_directory(BASE, "index.html")


@app.get("/api/csrf")
def get_csrf():
    if not session.get("csrf_token"):
        session["csrf_token"] = secrets.token_urlsafe(32)

    return jsonify({"token": session["csrf_token"]})


@app.get("/api/me")
def me():
    if not session.get("user_id"):
        return jsonify({"user": None})

    user = get_user()

    if not user:
        session.clear()
        return jsonify({"user": None})

    return jsonify({
        "user": dict(user)
    })


def check_login_limit(ip, email):
    now = int(time.time())

    with connect() as db:
        row = db.execute(
            """SELECT * FROM login_attempts
               WHERE ip = ? AND email = ?""",
            (ip, email)
        ).fetchone()

    if not row:
        return False

    return row["blocked_until"] > now


def register_failure(ip, email):
    now = int(time.time())

    with connect() as db:
        row = db.execute(
            """SELECT * FROM login_attempts
               WHERE ip = ? AND email = ?""",
            (ip, email)
        ).fetchone()

        if not row or now - row["first_attempt"] > 900:
            attempts = 1
            first = now
            blocked = 0
        else:
            attempts = row["attempts"] + 1
            first = row["first_attempt"]
            blocked = now + 900 if attempts >= 8 else 0

        db.execute(
            """INSERT OR REPLACE INTO login_attempts
               (ip, email, attempts, first_attempt, blocked_until)
               VALUES (?, ?, ?, ?, ?)""",
            (ip, email, attempts, first, blocked)
        )


def clear_failures(ip, email):
    with connect() as db:
        db.execute(
            "DELETE FROM login_attempts WHERE ip = ? AND email = ?",
            (ip, email)
        )


@app.post("/api/register")
@csrf_required
def register():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")

    if not isinstance(password, str):
        return response_error("Senha inválida.")

    if not name or len(name) > 60:
        return response_error("Nome inválido.")

    if len(email) > 254 or "@" not in email:
        return response_error("E-mail inválido.")

    if len(password) < 12 or len(password.encode("utf-8")) > 72:
        return response_error(
            "A senha precisa ter pelo menos 12 caracteres "
            "e no máximo 72 bytes."
        )

    password_hash = bcrypt.hashpw(
        password.encode("utf-8"),
        bcrypt.gensalt(rounds=12)
    ).decode("utf-8")

    user_id = str(uuid.uuid4())

    try:
        with connect() as db:
            db.execute(
                """INSERT INTO users
                   (id, name, email, password, created_at)
                   VALUES (?, ?, ?, ?, ?)""",
                (user_id, name, email, password_hash, int(time.time()))
            )
    except sqlite3.IntegrityError:
        return response_error("Não foi possível criar a conta. Verifique os dados.")

    session.clear()
    session["user_id"] = user_id
    session["csrf_token"] = secrets.token_urlsafe(32)
    session.permanent = True

    return jsonify({
        "message": "Conta criada.",
        "csrf": session["csrf_token"]
    }), 201


@app.post("/api/login")
@csrf_required
def login():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")
    ip = request.remote_addr or "unknown"

    if not isinstance(password, str):
        return response_error("Dados inválidos.", 401)

    if len(email) > 254 or len(password.encode("utf-8")) > 72:
        return response_error("E-mail ou senha incorretos.", 401)

    if check_login_limit(ip, email):
        return response_error(
            "Muitas tentativas. Aguarde 15 minutos.",
            429
        )

    with connect() as db:
        user = db.execute(
            "SELECT * FROM users WHERE email = ?",
            (email,)
        ).fetchone()

    valid = False

    if user:
        try:
            valid = bcrypt.checkpw(
                password.encode("utf-8"),
                user["password"].encode("utf-8")
            )
        except ValueError:
            valid = False

    if not valid:
        register_failure(ip, email)
        return response_error("E-mail ou senha incorretos.", 401)

    clear_failures(ip, email)

    session.clear()
    session["user_id"] = user["id"]
    session["csrf_token"] = secrets.token_urlsafe(32)
    session.permanent = True

    return jsonify({
        "message": "Login realizado.",
        "csrf": session["csrf_token"]
    })


@app.post("/api/logout")
@csrf_required
@login_required
def logout():
    session.clear()
    return jsonify({"message": "Sessão encerrada."})


@app.get("/api/projects")
@login_required
def get_projects():
    with connect() as db:
        rows = db.execute(
            """SELECT id, name, files, updated_at
               FROM projects WHERE user_id = ?
               ORDER BY updated_at DESC""",
            (session["user_id"],)
        ).fetchall()

    return jsonify({
        "projects": [
            {
                "id": row["id"],
                "name": row["name"],
                "files": json.loads(row["files"]),
                "updated": row["updated_at"]
            }
            for row in rows
        ]
    })


@app.post("/api/projects")
@csrf_required
@login_required
def save_project():
    data = request.get_json(silent=True) or {}

    project_id = str(data.get("id", ""))
    name = str(data.get("name", "")).strip()
    files = data.get("files")

    if not name or len(name) > 60:
        return response_error("Nome do projeto inválido.")

    if not isinstance(files, dict):
        return response_error("Arquivos inválidos.")

    if not all(
        isinstance(files.get(key), str)
        for key in ("html", "css", "js")
    ):
        return response_error("Arquivos incompletos.")

    if sum(len(files[key].encode("utf-8")) for key in ("html", "css", "js")) > 500_000:
        return response_error("Projeto muito grande.")

    try:
        uuid.UUID(project_id)
    except ValueError:
        return response_error("Identificador inválido.")

    files_json = json.dumps(
        {key: files[key] for key in ("html", "css", "js")},
        ensure_ascii=False
    )

    now = int(time.time())

    with connect() as db:
        existing = db.execute(
            "SELECT id FROM projects WHERE id = ? AND user_id = ?",
            (project_id, session["user_id"])
        ).fetchone()

        if existing:
            db.execute(
                """UPDATE projects
                   SET name = ?, files = ?, updated_at = ?
                   WHERE id = ? AND user_id = ?""",
                (name, files_json, now, project_id, session["user_id"])
            )
        else:
            db.execute(
                """INSERT INTO projects
                   (id, user_id, name, files, updated_at)
                   VALUES (?, ?, ?, ?, ?)""",
                (project_id, session["user_id"], name, files_json, now)
            )

    return jsonify({"message": "Projeto salvo."})


@app.delete("/api/projects/<project_id>")
@csrf_required
@login_required
def delete_project(project_id):
    with connect() as db:
        db.execute(
            "DELETE FROM projects WHERE id = ? AND user_id = ?",
            (project_id, session["user_id"])
        )

    return jsonify({"message": "Projeto excluído."})


if __name__ == "__main__":
    # Somente acesso local. Não exponha o servidor de desenvolvimento
    # diretamente à internet.
    app.run(host="127.0.0.1", port=5000, debug=False)
