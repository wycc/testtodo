# TODO List Web Application - Design Document

## 1. Overview

This project is a full-stack TODO list web application with user authentication.

- Backend: Flask + SQLite
- Frontend: React 18 (UMD) + Material UI 5 (UMD) + Babel Standalone
- Rendering mode: Server-served HTML shell + client-side React app

Primary goals:

1. Users must log in before accessing TODO data.
2. Each user can only access and modify their own TODO items.
3. Data persistence uses a local SQLite database.
4. If no users exist in DB, bootstrap default account `admin / 111`.


## 2. High-Level Architecture

### 2.1 Components

1. **HTTP/Web layer (Flask)**
   - Serves index page.
   - Exposes JSON API for auth and TODO CRUD.
   - Maintains login state through server-side session cookie.

2. **Application logic layer**
   - Input validation.
   - Login state checks.
   - Per-user authorization checks on TODO operations.

3. **Persistence layer (SQLite)**
   - `users` table for credentials.
   - `todos` table for per-user TODO data.
   - Foreign key relation to enforce ownership linkage.

4. **Frontend SPA-like UI (React + MUI)**
   - Bootstraps by checking `/api/me`.
   - Shows login/register view when unauthenticated.
   - Shows TODO management view when authenticated.


### 2.2 Request/Data Flow

1. Browser requests `/` and receives HTML shell.
2. React app loads from static bundle-like source ([`app.js`](static/app.js)).
3. On startup, frontend calls `/api/me` to restore session state.
4. If logged in, frontend fetches `/api/todos` and renders list.
5. User actions (login/register/create/toggle/delete/logout) call corresponding APIs.
6. Backend writes/reads SQLite and returns JSON responses.


## 3. Backend Design (Flask)

Backend entrypoint is [`app.py`](app.py).

### 3.1 Initialization

- `DB_PATH` points to local `todo.db`.
- `init_db()` creates required tables if missing.
- If `users` table is empty, inserts default user `admin / 111`.

### 3.2 Session/Auth Model

- Session keys after successful login/register:
  - `user_id`
  - `username`
  - `logged_in`
- Auth guard uses `_is_logged_in()`.
- Ownership checks use `_current_user_id()` in TODO queries.

### 3.3 API Endpoints

#### `POST /api/login`
- Request: `{ "username": string, "password": string }`
- Success `200`: `{ "username": string }`
- Error:
  - `400` missing fields
  - `401` invalid credentials

#### `POST /api/register`
- Request: `{ "username": string, "password": string }`
- Success `201`: `{ "username": string }` and auto-login
- Error:
  - `400` missing fields
  - `409` username already exists

#### `POST /api/logout`
- Clears session
- Success `200`: `{ "message": "Logged out." }`

#### `GET /api/me`
- Success `200`: `{ "logged_in": true, "username": string }`
- Unauthorized `401`: `{ "logged_in": false }`

#### `GET /api/todos`
- Auth required
- Success `200`: `{ "todos": Todo[] }`
- Unauthorized `401`

#### `POST /api/todos`
- Auth required
- Request: `{ "title": string, "description"?: string }`
- Success `201`: `{ "id": number, "title": string, "description": string, "done": false }`
- Error `400` if title empty

#### `PATCH /api/todos/:id`
- Auth required
- Request supports partial update:
  - `{ "title": string }`
  - `{ "description": string | null }`
  - `{ "done": boolean }`
  - or any combination of above
- Success `200`: updated todo object
- Error:
  - `400` invalid/empty title or invalid description type
  - `404` todo not found for current user

#### `DELETE /api/todos/:id`
- Auth required
- Success `200`: `{ "message": "Deleted." }`
- Error `404` if not found for current user


## 4. Data Model Design (SQLite)

Database file: `todo.db`

### 4.1 `users` table

| Column | Type | Constraints | Description |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | User identifier |
| username | TEXT | NOT NULL, UNIQUE | Login account |
| password | TEXT | NOT NULL | Plain text password (current implementation) |

### 4.2 `todos` table

| Column | Type | Constraints | Description |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | TODO identifier |
| user_id | INTEGER | NOT NULL, FK -> users(id) ON DELETE CASCADE | Owner user |
| title | TEXT | NOT NULL | TODO content |
| description | TEXT | NOT NULL DEFAULT '' | Multi-line details for the TODO item |
| done | INTEGER | NOT NULL DEFAULT 0 | Completion flag (0/1) |

### 4.3 Relationship

- One user has many TODO items (`users 1:N todos`).
- FK cascade delete ensures removing a user removes dependent TODO items.


## 5. Frontend Interaction Design

Frontend root files:

- HTML shell: [`index.html`](templates/index.html)
- React logic: [`app.js`](static/app.js)
- Styling: [`styles.css`](static/styles.css)

### 5.1 Bootstrapping

1. React mounts App component.
2. Calls `bootstrap()`:
   - `GET /api/me`
   - if authenticated: load TODO list via `GET /api/todos`
   - else: show auth form

### 5.2 Auth UI Flow

- Login form captures username/password.
- **Login** button -> `POST /api/login`.
- **Register** button -> `POST /api/register`.
- On success:
  - set `user` state
  - clear form
  - fetch TODO list
  - show success snackbar

### 5.3 TODO UI Flow

- Add TODO form -> `POST /api/todos`.
- Checkbox toggle -> `PATCH /api/todos/:id` with flipped `done`.
- Delete button -> `DELETE /api/todos/:id`.
- UI state updates are done by replacing/incrementally updating React state arrays.

### 5.4 User Feedback

- Error feedback: MUI Snackbar + Alert (severity `error`).
- Success feedback: MUI Snackbar + Alert (severity `success`).
- Header shows current username and logout action when authenticated.


## 6. Security & Reliability Notes

Current implementation is functional but has security limitations:

1. Passwords are stored in plain text.
2. `SECRET_KEY` is hardcoded in source.
3. No CSRF protection for state-changing endpoints.
4. No rate limit / brute-force protection on login.

Recommended minimum hardening:

- Use password hashing (`werkzeug.security` or `argon2/bcrypt`).
- Move secrets to environment variables.
- Consider CSRF strategy depending on auth/session design.
- Add audit-friendly logging and better error taxonomy.


## 7. Non-Functional Considerations

1. **Simplicity**: single-process Flask + SQLite is easy for local/dev usage.
2. **Maintainability**: backend API and frontend state logic are clearly separated.
3. **Scalability limits**: SQLite and in-file frontend setup are not ideal for high concurrency.


## 8. Future Improvements

### 8.1 Backend

1. Introduce service/repository layers to separate HTTP and DB logic.
2. Add migration tooling (Alembic-like flow, or schema versioning script).
3. Add automated tests:
   - unit tests for validation logic
   - integration tests for auth and TODO endpoints

### 8.2 Frontend

1. Split single-file React code into reusable components.
2. Add edit-title interaction for existing TODO items.
3. Add filter/sort features (all/active/completed).
4. Add optimistic UI with rollback strategy.

### 8.3 Security/Operations

1. Password hashing + optional password policy.
2. Config-driven environment separation (`dev/staging/prod`).
3. Containerization and CI pipeline for lint/test/deploy steps.
4. Add `.env.example` and operational runbook documentation.


## 9. Acceptance Mapping to Original Requirements

1. **Login required before TODO usage**: implemented via session checks on TODO APIs.
2. **Backend with Flask**: implemented.
3. **Frontend with React + Material UI**: implemented via CDN UMD modules.
4. **SQLite persistence**: implemented in `todo.db`.
5. **Default account `admin/111` when DB has no users**: implemented in `init_db()`.

