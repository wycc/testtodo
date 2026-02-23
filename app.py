from __future__ import annotations

import sqlite3
from pathlib import Path

from flask import Flask, jsonify, render_template, request, session


app = Flask(__name__)
app.config["SECRET_KEY"] = "dev-secret-key-change-me"
DB_PATH = Path(__file__).resolve().parent / "todo.db"


def _get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    with _get_db_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS todos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                done INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            """
        )

        todo_columns = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(todos)").fetchall()
        }
        if "description" not in todo_columns:
            conn.execute(
                "ALTER TABLE todos ADD COLUMN description TEXT NOT NULL DEFAULT ''"
            )

        user_count = conn.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
        if user_count == 0:
            conn.execute(
                "INSERT INTO users (username, password) VALUES (?, ?)",
                ("admin", "111"),
            )
        conn.commit()


def _todo_from_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "done": bool(row["done"]),
    }


def _is_logged_in() -> bool:
    return bool(session.get("user_id"))


def _current_user_id() -> int | None:
    user_id = session.get("user_id")
    if user_id is None:
        return None
    return int(user_id)


@app.route("/")
def index():
    return render_template("index.html")


@app.post("/api/login")
def login():
    payload = request.get_json(silent=True) or {}
    username = (payload.get("username") or "").strip()
    password = (payload.get("password") or "").strip()

    if not username or not password:
        return jsonify({"message": "Username and password are required."}), 400

    with _get_db_connection() as conn:
        user = conn.execute(
            "SELECT id, username FROM users WHERE username = ? AND password = ?",
            (username, password),
        ).fetchone()

    if user is None:
        return jsonify({"message": "Invalid username or password."}), 401

    session.clear()
    session["user_id"] = user["id"]
    session["username"] = user["username"]
    session["logged_in"] = True
    return jsonify({"username": user["username"]})


@app.post("/api/register")
def register():
    payload = request.get_json(silent=True) or {}
    username = (payload.get("username") or "").strip()
    password = (payload.get("password") or "").strip()

    if not username or not password:
        return jsonify({"message": "Username and password are required."}), 400

    try:
        with _get_db_connection() as conn:
            cursor = conn.execute(
                "INSERT INTO users (username, password) VALUES (?, ?)",
                (username, password),
            )
            conn.commit()
            user_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        return jsonify({"message": "Username already exists."}), 409

    session.clear()
    session["user_id"] = user_id
    session["username"] = username
    session["logged_in"] = True
    return jsonify({"username": username}), 201


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify({"message": "Logged out."})


@app.get("/api/me")
def me():
    if not _is_logged_in():
        return jsonify({"logged_in": False}), 401
    return jsonify({"logged_in": True, "username": session.get("username", "")})


@app.get("/api/todos")
def list_todos():
    if not _is_logged_in():
        return jsonify({"message": "Unauthorized"}), 401

    user_id = _current_user_id()
    with _get_db_connection() as conn:
        rows = conn.execute(
            "SELECT id, title, description, done FROM todos WHERE user_id = ? ORDER BY id",
            (user_id,),
        ).fetchall()

    return jsonify({"todos": [_todo_from_row(row) for row in rows]})


@app.post("/api/todos")
def create_todo():
    if not _is_logged_in():
        return jsonify({"message": "Unauthorized"}), 401

    payload = request.get_json(silent=True) or {}
    title = (payload.get("title") or "").strip()
    description = payload.get("description")
    if description is None:
        description = ""
    elif not isinstance(description, str):
        return jsonify({"message": "Description must be a string."}), 400
    if not title:
        return jsonify({"message": "Title is required."}), 400

    user_id = _current_user_id()
    with _get_db_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO todos (user_id, title, description, done) VALUES (?, ?, ?, 0)",
            (user_id, title, description),
        )
        conn.commit()
        todo_id = cursor.lastrowid

    return (
        jsonify(
            {
                "id": todo_id,
                "title": title,
                "description": description,
                "done": False,
            }
        ),
        201,
    )


@app.patch("/api/todos/<int:todo_id>")
def update_todo(todo_id: int):
    if not _is_logged_in():
        return jsonify({"message": "Unauthorized"}), 401

    payload = request.get_json(silent=True) or {}
    user_id = _current_user_id()

    with _get_db_connection() as conn:
        row = conn.execute(
            "SELECT id, title, description, done FROM todos WHERE id = ? AND user_id = ?",
            (todo_id, user_id),
        ).fetchone()
        if row is None:
            return jsonify({"message": "Todo not found."}), 404

        next_title = row["title"]
        next_description = row["description"]
        next_done = bool(row["done"])

        if "title" in payload:
            title = (payload.get("title") or "").strip()
            if not title:
                return jsonify({"message": "Title is required."}), 400
            next_title = title

        if "done" in payload:
            next_done = bool(payload.get("done"))

        if "description" in payload:
            description = payload.get("description")
            if description is None:
                next_description = ""
            elif not isinstance(description, str):
                return jsonify({"message": "Description must be a string."}), 400
            else:
                next_description = description

        conn.execute(
            "UPDATE todos SET title = ?, description = ?, done = ? WHERE id = ? AND user_id = ?",
            (next_title, next_description, int(next_done), todo_id, user_id),
        )
        conn.commit()

    return jsonify(
        {
            "id": todo_id,
            "title": next_title,
            "description": next_description,
            "done": next_done,
        }
    )


@app.delete("/api/todos/<int:todo_id>")
def delete_todo(todo_id: int):
    if not _is_logged_in():
        return jsonify({"message": "Unauthorized"}), 401

    user_id = _current_user_id()
    with _get_db_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM todos WHERE id = ? AND user_id = ?",
            (todo_id, user_id),
        )
        conn.commit()

    if cursor.rowcount == 0:
        return jsonify({"message": "Todo not found."}), 404

    return jsonify({"message": "Deleted."})


init_db()


if __name__ == "__main__":
    app.run(debug=True)

