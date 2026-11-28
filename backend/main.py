import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware

import database
from analyzer import analyze_issue
from schemas import AnalysisResult, IssueInput, IssueResponse, IssueStats


PriorityParam = Literal["High", "Medium", "Low"]
StatusParam = Literal["Open", "Resolved"]


def get_allowed_origins() -> list[str]:
    default_origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
    raw_origins = os.getenv("CORS_ORIGINS", "").strip()
    if not raw_origins:
        return default_origins
    origins = [origin.strip().rstrip("/") for origin in raw_origins.split(",") if origin.strip()]
    return origins or default_origins


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.initialize_database()
    yield


app = FastAPI(
    title="CampusFix AI",
    description="Report, classify, and track campus maintenance issues.",
    version="1.1.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": "CampusFix AI API",
        "version": app.version,
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health")
def health() -> dict[str, str]:
    try:
        database.ping()
    except Exception as error:  # pragma: no cover - defensive
        raise HTTPException(status_code=503, detail="Database unavailable") from error
    return {"status": "ok", "database": "ok"}


@app.get("/stats", response_model=IssueStats)
def get_stats() -> IssueStats:
    return IssueStats(**database.issue_stats())


@app.get("/issues", response_model=list[IssueResponse])
def get_issues(
    priority: PriorityParam | None = Query(default=None),
    status: StatusParam | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
) -> list[IssueResponse]:
    return database.list_issues(priority=priority, status=status, search=search)


@app.get("/issues/{issue_id}", response_model=IssueResponse)
def get_issue(issue_id: int) -> IssueResponse:
    issue = database.get_issue(issue_id)
    if issue is None:
        raise HTTPException(status_code=404, detail="Issue not found")
    return issue


@app.post("/analyze", response_model=AnalysisResult)
def analyze(issue: IssueInput) -> AnalysisResult:
    return analyze_issue(issue)


@app.post("/issues", response_model=IssueResponse, status_code=201)
def submit_issue(issue: IssueInput) -> IssueResponse:
    analysis = analyze_issue(issue)
    return database.create_issue(
        title=issue.title,
        description=issue.description,
        location=issue.location,
        category=analysis.category,
        priority=analysis.priority,
        summary=analysis.summary,
    )


@app.patch("/issues/{issue_id}/resolve", response_model=IssueResponse)
def mark_resolved(issue_id: int) -> IssueResponse:
    issue = database.resolve_issue(issue_id)
    if issue is None:
        raise HTTPException(status_code=404, detail="Issue not found")
    return issue


@app.patch("/issues/{issue_id}/reopen", response_model=IssueResponse)
def reopen_issue(issue_id: int) -> IssueResponse:
    issue = database.reopen_issue(issue_id)
    if issue is None:
        raise HTTPException(status_code=404, detail="Issue not found")
    return issue


@app.delete("/issues/{issue_id}", status_code=204)
def delete_issue(issue_id: int) -> Response:
    if not database.delete_issue(issue_id):
        raise HTTPException(status_code=404, detail="Issue not found")
    return Response(status_code=204)
