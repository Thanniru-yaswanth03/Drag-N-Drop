import pytest
from fastapi.testclient import TestClient
from main import app
import database

client = TestClient(app)

def test_full_auth_flow_and_session_lifecycle(tmp_path, monkeypatch):
    db_file = tmp_path / "test_auth.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    database.init_db(db_file)

    # 1. Register a new user
    reg_resp = client.post("/api/auth/register", json={"username": "NewUser1", "password": "securepassword123"})
    assert reg_resp.status_code == 200
    reg_data = reg_resp.json()
    assert reg_data["success"] is True
    assert reg_data["user"] == "newuser1"
    token1 = reg_data["token"]
    assert token1.startswith("sess-")

    # 2. Verify /api/auth/me with Bearer token
    me_resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token1}"})
    assert me_resp.status_code == 200
    assert me_resp.json() == {"user": "newuser1", "authenticated": True}

    # 3. Verify case-insensitive login
    login_resp = client.post("/api/auth/login", json={"username": "NEWUSER1", "password": "securepassword123"})
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert login_data["success"] is True
    assert login_data["user"] == "newuser1"

    # 4. Verify duplicate registration rejected
    dup_resp = client.post("/api/auth/register", json={"username": "newuser1", "password": "anotherpassword"})
    assert dup_resp.status_code == 400
    assert "already taken" in dup_resp.json()["detail"].lower()

    # 5. Verify invalid login password
    bad_login = client.post("/api/auth/login", json={"username": "newuser1", "password": "wrongpassword"})
    assert bad_login.status_code == 401

    # 6. Verify logout revokes token
    logout_resp = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token1}"})
    assert logout_resp.status_code == 200

    # 7. Revoked token is rejected on /api/auth/me
    unauth_resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token1}"})
    assert unauth_resp.status_code == 401


def test_expired_and_malformed_sessions_rejected(tmp_path):
    db_file = tmp_path / "test_expiry.db"
    database.init_db(db_file)
    reg = database.register_user("expuser", "pass1234", db_path=db_file)
    token = reg["token"]

    conn = database.get_db_connection(db_file)
    cur = conn.cursor()
    cur.execute("UPDATE sessions SET expires_at = ? WHERE token = ?", ("2020-01-01T00:00:00Z", token))
    conn.commit()
    conn.close()

    assert database.verify_session_token(token, db_path=db_file) is None

    # Confirm malformed expires_at fails closed
    reg2 = database.register_user("badexp", "pass1234", db_path=db_file)
    token2 = reg2["token"]
    conn = database.get_db_connection(db_file)
    cur = conn.cursor()
    cur.execute("UPDATE sessions SET expires_at = ? WHERE token = ?", ("not-a-timestamp", token2))
    conn.commit()
    conn.close()

    assert database.verify_session_token(token2, db_path=db_file) is None


def test_legacy_password_hash_upgrades_on_login(tmp_path):
    db_file = tmp_path / "test_legacy_upgrade.db"
    database.init_db(db_file)
    legacy_hash = database.hash_password("mypassword", "drag_n_drop_salt")
    conn = database.get_db_connection(db_file)
    cur = conn.cursor()
    cur.execute(
        "INSERT INTO users (id, username, password_hash, password_salt) VALUES (?, ?, ?, ?)",
        ("user-legacy1", "legacyuser", legacy_hash, "legacy"),
    )
    conn.commit()
    conn.close()

    sess = database.authenticate_user("legacyuser", "mypassword", db_path=db_file)
    assert sess is not None

    conn = database.get_db_connection(db_file)
    cur = conn.cursor()
    cur.execute("SELECT password_hash, password_salt FROM users WHERE id = ?", ("user-legacy1",))
    row = cur.fetchone()
    conn.close()
    assert row["password_salt"] != "legacy"
    assert row["password_hash"] != "mypassword"
    assert database.verify_password("mypassword", row["password_hash"], row["password_salt"])


def test_move_card_reindexes_sibling_positions(tmp_path):
    db_file = tmp_path / "test_move_order.db"
    database.init_db(db_file)
    database.register_user("mover", "pass1234", db_path=db_file)
    projs = database.get_projects("mover", db_path=db_file)
    proj_id = projs[0]["id"]
    board = database.get_board("mover", db_path=db_file, project_id=proj_id)
    col0 = board["columns"][0]["id"]
    col1 = board["columns"][1]["id"]

    database.add_card("mover", col0, "c1", "One", db_path=db_file)
    database.add_card("mover", col0, "c2", "Two", db_path=db_file)
    database.add_card("mover", col1, "c3", "Three", db_path=db_file)

    database.move_card("c2", col1, 0, user_id="mover", db_path=db_file)
    refreshed = database.get_board("mover", db_path=db_file, project_id=proj_id)
    assert refreshed["columns"][0]["cardIds"] == ["c1"]
    assert refreshed["columns"][1]["cardIds"] == ["c2", "c3"]


def test_ai_test_requires_auth_and_health_hides_sensitive_counts():
    unauth_ai = client.post("/api/ai/test")
    assert unauth_ai.status_code == 401

    for path in ("/api/health", "/api/health/db", "/api/diagnostics/db"):
        resp = client.get(path)
        assert resp.status_code == 200
        body = resp.json()
        flat_keys = set(body.keys()) | set(body.get("database", {}).keys())
        for sensitive in ("userCount", "boardCount", "cardCount", "sessionCount", "connectionError", "configuredUrl"):
            assert sensitive not in flat_keys
