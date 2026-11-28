import json
import logging
import os
import urllib.error
import urllib.request

from dotenv import load_dotenv
from pydantic import ValidationError

from schemas import AnalysisResult, IssueInput


load_dotenv()
logger = logging.getLogger(__name__)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash"

CATEGORY_KEYWORDS = {
    "Network": ("wifi", "wi-fi", "internet", "router", "network", "ethernet"),
    "Water": (
        "water",
        "leak",
        "leaks",
        "leakage",
        "leaking",
        "tap",
        "pipe",
        "flood",
        "overflow",
    ),
    "Electrical": (
        "fan",
        "light",
        "switch",
        "socket",
        "electricity",
        "electrical",
        "shock",
        "spark",
        "sparking",
        "fire",
        "power outage",
        "power cut",
    ),
    "Cleanliness": (
        "dirty",
        "garbage",
        "trash",
        "dust",
        "toilet",
        "cleaning",
        "sanitation",
        "smell",
    ),
    "Furniture": ("chair", "desk", "bench", "table", "furniture", "door", "window"),
}

HIGH_PRIORITY_TERMS = (
    "fire",
    "smoke",
    "spark",
    "sparking",
    "electric shock",
    "electrocution",
    "exposed wire",
    "major leakage",
    "major leak",
    "burst pipe",
    "flood",
    "gas leak",
    "gas smell",
    "no electricity",
    "power outage",
    "power cut",
    "no power",
    "trapped",
    "stuck inside",
    "stuck between",
    "emergency",
    "urgent",
    "injury",
    "injured",
    "danger",
    "dangerous",
    "unsafe",
    "hazard",
    "collapse",
    "collapsed",
    "broken glass",
)

LOW_PRIORITY_TERMS = (
    "minor",
    "cosmetic",
    "small damage",
    "slightly",
    "non-urgent",
    "non urgent",
    "scratch",
)

NETWORK_OUTAGE_SCOPE = (
    "all computers",
    "entire lab",
    "whole lab",
    "all of the lab",
    "entire classroom",
    "whole classroom",
    "entire class",
    "whole class",
    "whole building",
    "entire building",
    "campus-wide",
    "campus wide",
)

NETWORK_OUTAGE_SIGNALS = (
    "stopped working",
    "not working",
    "unavailable",
    "outage",
    "down",
    "no connection",
    "disconnected",
)


def analyze_issue(issue: IssueInput) -> AnalysisResult:
    if GEMINI_API_KEY:
        try:
            return _analyze_with_gemini(issue)
        except (
            OSError,
            TimeoutError,
            urllib.error.URLError,
            json.JSONDecodeError,
            KeyError,
            IndexError,
            TypeError,
            ValueError,
            ValidationError,
        ) as error:
            logger.warning("Gemini analysis failed; using local fallback: %s", error)
    return _analyze_locally(issue)


def _analyze_locally(issue: IssueInput) -> AnalysisResult:
    text = f"{issue.title} {issue.description}".lower()
    category = next(
        (
            name
            for name, keywords in CATEGORY_KEYWORDS.items()
            if any(keyword in text for keyword in keywords)
        ),
        "Other",
    )

    is_low_priority = any(term in text for term in LOW_PRIORITY_TERMS)
    is_network_outage = (
        any(term in text for term in ("wifi", "wi-fi", "internet", "network", "ethernet"))
        and any(term in text for term in NETWORK_OUTAGE_SCOPE)
        and any(term in text for term in NETWORK_OUTAGE_SIGNALS)
    )
    is_water_emergency = (
        category == "Water"
        and any(term in text for term in ("leak", "leaking", "flood", "burst", "overflow"))
        and not is_low_priority
    )

    if (
        is_network_outage
        or is_water_emergency
        or any(term in text for term in HIGH_PRIORITY_TERMS)
    ):
        priority = "High"
    elif is_low_priority:
        priority = "Low"
    elif category != "Other":
        priority = "Medium"
    else:
        priority = "Low"

    return AnalysisResult(
        category=category,
        priority=priority,
        summary=_build_summary(issue),
    )


def _build_summary(issue: IssueInput) -> str:
    title = issue.title.strip().rstrip(".")
    location = issue.location.strip()
    if location and location.lower() not in title.lower():
        summary = f"{title} in {location}"
    else:
        summary = title
    if len(summary) > 240:
        summary = summary[:237].rstrip() + "..."
    return summary


def _analyze_with_gemini(issue: IssueInput) -> AnalysisResult:
    prompt = (
        "Analyze this campus maintenance report. Return only a JSON object with keys "
        '"category", "priority", and "summary". Category must be one of Electrical, '
        "Network, Cleanliness, Water, Furniture, Other. Priority must be High, Medium, "
        "or Low. Keep summary short. Prioritize safety hazards, major leaks, power "
        "loss, and campus-wide or whole-lab network outages as High. "
        f"Title: {issue.title}\nDescription: {issue.description}\nLocation: {issue.location}"
    )
    request_body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
    )
    request = urllib.request.Request(
        url,
        data=json.dumps(request_body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=12) as response:
        payload = json.loads(response.read().decode("utf-8"))
    result_text = payload["candidates"][0]["content"]["parts"][0]["text"]
    return AnalysisResult.model_validate(json.loads(result_text))
