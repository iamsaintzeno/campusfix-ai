from analyzer import analyze_issue
from schemas import IssueInput


def make_issue(title: str, description: str | None = None, location: str = "Room 1") -> IssueInput:
    return IssueInput(
        title=title,
        description=description or title,
        location=location,
    )


def test_electrical_hazard_is_high_priority():
    result = analyze_issue(
        make_issue("Spark from the switch board", "There is smoke and sparking.")
    )
    assert result.category == "Electrical"
    assert result.priority == "High"


def test_minor_cosmetic_report_is_low_priority():
    result = analyze_issue(
        make_issue("Minor scratch on desk", "A slightly cosmetic scratch.")
    )
    assert result.priority == "Low"


def test_whole_lab_network_outage_is_high_priority():
    result = analyze_issue(
        make_issue(
            "Wi-Fi down",
            "All computers in the entire lab stopped working.",
            location="Computer Lab 3",
        )
    )
    assert result.category == "Network"
    assert result.priority == "High"


def test_water_leak_is_high_priority():
    result = analyze_issue(
        make_issue("Water leak", "Water is leaking from a pipe in the hallway.")
    )
    assert result.category == "Water"
    assert result.priority == "High"


def test_trapped_people_are_high_priority():
    result = analyze_issue(
        make_issue(
            "Elevator stuck between floors",
            "The lift stopped and two people are trapped inside.",
            location="Block C",
        )
    )
    assert result.priority == "High"


def test_summary_does_not_repeat_location_already_in_title():
    result = analyze_issue(make_issue("Broken fan in Room 204", location="Room 204"))
    assert result.summary == "Broken fan in Room 204"


def test_unknown_report_falls_back_to_other():
    result = analyze_issue(make_issue("Something odd", "Nothing matches here."))
    assert result.category == "Other"
    assert result.priority == "Low"
