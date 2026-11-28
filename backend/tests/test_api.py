from fastapi.testclient import TestClient

import database
import main


def test_api_lifecycle(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "api.db")

    with TestClient(main.app) as client:
        assert client.get("/health").json() == {"status": "ok", "database": "ok"}
        assert client.get("/").json()["name"] == "CampusFix AI API"
        assert len(client.get("/issues").json()) == 4

        created = client.post(
            "/issues",
            json={
                "title": "Spark from socket",
                "description": "The socket sparked and smoked during class.",
                "location": "Room 204",
            },
        )
        assert created.status_code == 201
        body = created.json()
        assert body["category"] == "Electrical"
        assert body["priority"] == "High"
        assert body["status"] == "Open"
        issue_id = body["id"]

        assert client.get(f"/issues/{issue_id}").status_code == 200
        assert all(
            issue["priority"] == "High"
            for issue in client.get("/issues?priority=High").json()
        )
        assert client.get("/issues?search=Room%20204").json()

        resolved = client.patch(f"/issues/{issue_id}/resolve")
        assert resolved.status_code == 200
        assert resolved.json()["status"] == "Resolved"
        assert resolved.json()["resolved_at"]

        reopened = client.patch(f"/issues/{issue_id}/reopen")
        assert reopened.json()["status"] == "Open"
        assert reopened.json()["resolved_at"] is None

        stats = client.get("/stats").json()
        assert stats["total"] == 5
        assert stats["open"] == 5

        assert client.delete(f"/issues/{issue_id}").status_code == 204
        assert client.get(f"/issues/{issue_id}").status_code == 404
        assert client.get("/stats").json()["total"] == 4
