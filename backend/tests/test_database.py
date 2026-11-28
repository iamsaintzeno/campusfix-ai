import database


def use_temp_database(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "campusfix.db")
    database.initialize_database()


def test_seeds_demo_issues_once(tmp_path, monkeypatch):
    use_temp_database(tmp_path, monkeypatch)
    assert len(database.list_issues()) == 4

    database.initialize_database()
    assert len(database.list_issues()) == 4


def test_issue_lifecycle(tmp_path, monkeypatch):
    use_temp_database(tmp_path, monkeypatch)

    created = database.create_issue(
        title="Broken chair",
        description="The chair in Room 12 is broken.",
        location="Room 12",
        category="Furniture",
        priority="Medium",
        summary="Broken chair in Room 12",
    )
    assert created.id
    assert created.status == "Open"
    assert created.resolved_at is None

    assert database.get_issue(created.id) is not None

    resolved = database.resolve_issue(created.id)
    assert resolved is not None
    assert resolved.status == "Resolved"
    assert resolved.resolved_at is not None

    reopened = database.reopen_issue(created.id)
    assert reopened is not None
    assert reopened.status == "Open"
    assert reopened.resolved_at is None

    assert database.delete_issue(created.id) is True
    assert database.get_issue(created.id) is None
    assert database.delete_issue(created.id) is False


def test_filters_and_stats(tmp_path, monkeypatch):
    use_temp_database(tmp_path, monkeypatch)

    high = database.list_issues(priority="High")
    assert high and all(issue.priority == "High" for issue in high)

    network = database.list_issues(search="Lab 3")
    assert len(network) == 1

    stats = database.issue_stats()
    assert stats["total"] == 4
    assert stats["open"] == 4
    assert stats["resolved"] == 0
    assert stats["high"] == 2
    assert stats["high_open"] == 2
