import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  ClipboardList,
  Clock3,
  Filter,
  LayoutDashboard,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";

import { api } from "./api";
import useDebouncedValue from "./hooks/useDebouncedValue";
import IssueCard from "./components/IssueCard";
import IssueDetail from "./components/IssueDetail";
import PriorityBadge from "./components/PriorityBadge";
import StatCard from "./components/StatCard";
import ToastStack from "./components/ToastStack";
import { timeAgo } from "./utils/format";

const PRIORITY_FILTERS = ["All", "High", "Medium", "Low"];
const STATUS_FILTERS = ["All", "Open", "Resolved"];
const EMPTY_STATS = {
  total: 0,
  high: 0,
  medium: 0,
  low: 0,
  open: 0,
  resolved: 0,
  high_open: 0,
};

function App() {
  const [activeTab, setActiveTab] = useState("report");
  const [issues, setIssues] = useState([]);
  const [recentIssues, setRecentIssues] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [refreshToken, setRefreshToken] = useState(0);
  const [loadingIssues, setLoadingIssues] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toasts, setToasts] = useState([]);

  const [form, setForm] = useState({ title: "", description: "", location: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submittedIssue, setSubmittedIssue] = useState(null);

  const pushToast = useCallback((type, message) => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((current) => [...current, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const refreshAll = useCallback(() => {
    setRefreshToken((value) => value + 1);
  }, []);

  const closeDetail = useCallback(() => setSelectedIssue(null), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingIssues(true);
    setLoadError("");

    api
      .listIssues(
        { priority: priorityFilter, status: statusFilter, search: debouncedSearch },
        controller.signal,
      )
      .then((data) => setIssues(data))
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingIssues(false);
      });

    return () => controller.abort();
  }, [priorityFilter, statusFilter, debouncedSearch, refreshToken]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .stats(controller.signal)
      .then((data) => setStats(data))
      .catch(() => {});
    return () => controller.abort();
  }, [refreshToken]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .listIssues({}, controller.signal)
      .then((data) => setRecentIssues(data.slice(0, 3)))
      .catch(() => {});
    return () => controller.abort();
  }, [refreshToken]);

  const hasActiveFilters =
    priorityFilter !== "All" || statusFilter !== "All" || search.trim() !== "";

  function clearFilters() {
    setPriorityFilter("All");
    setStatusFilter("All");
    setSearch("");
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submitIssue(event) {
    event.preventDefault();
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
    };

    if (!payload.title || !payload.description || !payload.location) {
      setSubmitError("Please fill in the title, description, and location.");
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    setSubmittedIssue(null);

    try {
      const created = await api.createIssue(payload);
      setSubmittedIssue(created);
      setForm({ title: "", description: "", location: "" });
      pushToast("success", "Report submitted and analyzed.");
      refreshAll();
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  const applyUpdatedIssue = useCallback((updated) => {
    setIssues((current) =>
      current.map((issue) => (issue.id === updated.id ? updated : issue)),
    );
    setSelectedIssue((current) =>
      current && current.id === updated.id ? updated : current,
    );
  }, []);

  async function handleResolve(issue) {
    setBusyId(issue.id);
    try {
      const updated = await api.resolveIssue(issue.id);
      applyUpdatedIssue(updated);
      pushToast("success", `Report #${issue.id} marked resolved.`);
      refreshAll();
    } catch (error) {
      pushToast("error", error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleReopen(issue) {
    setBusyId(issue.id);
    try {
      const updated = await api.reopenIssue(issue.id);
      applyUpdatedIssue(updated);
      pushToast("success", `Report #${issue.id} reopened.`);
      refreshAll();
    } catch (error) {
      pushToast("error", error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(issue) {
    if (!window.confirm(`Delete report #${issue.id}? This cannot be undone.`)) {
      return;
    }

    setBusyId(issue.id);
    try {
      await api.deleteIssue(issue.id);
      setIssues((current) => current.filter((item) => item.id !== issue.id));
      setSelectedIssue((current) =>
        current && current.id === issue.id ? null : current,
      );
      pushToast("success", `Report #${issue.id} deleted.`);
      refreshAll();
    } catch (error) {
      pushToast("error", error.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="/"
          aria-label="CampusFix AI home"
          onClick={(event) => {
            event.preventDefault();
            setActiveTab("report");
          }}
        >
          <span className="brand-mark">
            <Wrench size={19} strokeWidth={2.4} />
          </span>
          <span className="brand-name">
            Campus<span>Fix</span>
          </span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button
            className={`nav-item ${activeTab === "report" ? "active" : ""}`}
            onClick={() => setActiveTab("report")}
            type="button"
          >
            <Plus size={18} />
            <span>Report an issue</span>
          </button>
          <button
            className={`nav-item ${activeTab === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveTab("dashboard")}
            type="button"
          >
            <LayoutDashboard size={18} />
            <span>Admin dashboard</span>
            {stats.open > 0 && <span className="nav-count">{stats.open}</span>}
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="campus-card">
            <span className="campus-dot" />
            <div>
              <strong>Campus operations</strong>
              <span>Facilities portal</span>
            </div>
          </div>
          <div className="sidebar-foot">
            CAMPUSFIX AI <span>•</span> MVP 1.1
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            Workspace <ChevronRight size={14} />{" "}
            <strong>
              {activeTab === "report" ? "Report an issue" : "Admin dashboard"}
            </strong>
          </div>
          <div className="topbar-right">
            <span className={`system-status ${loadError ? "offline" : ""}`}>
              <span />
              {loadError ? "Connection issue" : "System operational"}
            </span>
            <span className="avatar">CF</span>
          </div>
        </header>

        {activeTab === "report" ? (
          <section className="page-content report-page">
            <div className="page-heading">
              <div>
                <div className="eyebrow">CAMPUS CARE, MADE SIMPLE</div>
                <h1>Report an issue</h1>
                <p>Tell us what needs attention. We’ll route it to the right team.</p>
              </div>
              <div className="heading-icon">
                <ClipboardList size={23} />
              </div>
            </div>

            <div className="report-layout">
              <section className="panel form-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Issue details</h2>
                    <p>Provide a few details to help us get started.</p>
                  </div>
                  <span className="required-note">
                    <i /> Required fields
                  </span>
                </div>

                <form onSubmit={submitIssue}>
                  <label className="field-label" htmlFor="title">
                    Issue title <span>*</span>
                  </label>
                  <input
                    id="title"
                    name="title"
                    value={form.title}
                    onChange={updateField}
                    placeholder="e.g. Wi-Fi not working in Lab 3"
                    maxLength={160}
                    required
                  />
                  <div className="field-hint">
                    <span>Keep it short and specific.</span>
                    <span className="char-count">{form.title.length}/160</span>
                  </div>

                  <label className="field-label" htmlFor="description">
                    Description <span>*</span>
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    value={form.description}
                    onChange={updateField}
                    placeholder="Describe what happened and how it’s affecting you…"
                    rows={5}
                    maxLength={4000}
                    required
                  />
                  <div className="field-hint">
                    <span>Include when it started and who is affected.</span>
                    <span className="char-count">{form.description.length}/4000</span>
                  </div>

                  <label className="field-label location-label" htmlFor="location">
                    Location <span>*</span>
                  </label>
                  <div className="input-with-icon">
                    <MapPin size={17} />
                    <input
                      id="location"
                      name="location"
                      value={form.location}
                      onChange={updateField}
                      placeholder="e.g. Computer Lab 3, Block A"
                      maxLength={200}
                      required
                    />
                  </div>

                  {submitError && (
                    <div className="alert error-alert" role="alert">
                      {submitError}
                    </div>
                  )}

                  <button
                    className="primary-button submit-button"
                    type="submit"
                    disabled={submitting}
                  >
                    <Sparkles size={17} />
                    {submitting ? "Analyzing & submitting…" : "Analyze & Submit"}
                    <ChevronRight size={17} className="button-chevron" />
                  </button>
                  <div className="privacy-note">
                    <span className="shield-icon">✓</span> Your report will be shared
                    with the campus facilities team.
                  </div>
                </form>
              </section>

              <aside className="report-aside">
                {submittedIssue ? (
                  <section className="panel result-panel">
                    <div className="result-icon">
                      <Check size={19} />
                    </div>
                    <div className="result-kicker">
                      REPORT #{submittedIssue.id} SUBMITTED
                    </div>
                    <h2>You’re all set.</h2>
                    <p>Your issue is in the queue. Here’s how our analyzer classified it.</p>
                    <div className="result-detail">
                      <span>Category</span>
                      <strong>{submittedIssue.category}</strong>
                    </div>
                    <div className="result-detail">
                      <span>Priority</span>
                      <PriorityBadge priority={submittedIssue.priority} />
                    </div>
                    <div className="result-summary">
                      <span>AI SUMMARY</span>
                      <p>{submittedIssue.summary}</p>
                    </div>
                    <div className="result-actions">
                      <button
                        className="text-button"
                        onClick={() => setActiveTab("dashboard")}
                        type="button"
                      >
                        View dashboard <ArrowUpRight size={15} />
                      </button>
                      <button
                        className="text-button muted"
                        onClick={() => setSubmittedIssue(null)}
                        type="button"
                      >
                        Report another <Plus size={15} />
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="how-card">
                    <div className="how-icon">
                      <Sparkles size={18} />
                    </div>
                    <h3>Smarter issue routing</h3>
                    <p>
                      Each report is automatically categorized and prioritized, so the
                      right team can respond sooner.
                    </p>
                    <div className="how-step">
                      <span>01</span>
                      <div>
                        <strong>Describe</strong>
                        <small>Share the issue and location</small>
                      </div>
                    </div>
                    <div className="how-step">
                      <span>02</span>
                      <div>
                        <strong>Analyze</strong>
                        <small>AI sorts category and urgency</small>
                      </div>
                    </div>
                    <div className="how-step">
                      <span>03</span>
                      <div>
                        <strong>Resolve</strong>
                        <small>Facilities team takes it from here</small>
                      </div>
                    </div>
                  </section>
                )}

                {recentIssues.length > 0 && (
                  <section className="panel recent-panel">
                    <div className="recent-head">
                      <h3>Recent reports</h3>
                      <button
                        className="text-button"
                        onClick={() => setActiveTab("dashboard")}
                        type="button"
                      >
                        View all <ChevronRight size={14} />
                      </button>
                    </div>
                    <ul className="recent-list">
                      {recentIssues.map((issue) => (
                        <li key={issue.id}>
                          <button
                            className="recent-item"
                            onClick={() => setSelectedIssue(issue)}
                            type="button"
                          >
                            <span className="recent-title">{issue.title}</span>
                            <span className="recent-meta">
                              <PriorityBadge priority={issue.priority} />
                              <span>{timeAgo(issue.created_at)}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <div className="aside-tip">
                  <span>💡</span>
                  <p>
                    <strong>Help us help you.</strong> Specific locations and clear
                    descriptions make reports easier to resolve.
                  </p>
                </div>
              </aside>
            </div>
          </section>
        ) : (
          <section className="page-content dashboard-page">
            <div className="page-heading dashboard-heading">
              <div>
                <div className="eyebrow">CAMPUS OPERATIONS</div>
                <h1>Issue dashboard</h1>
                <p>A live view of reports submitted across your campus.</p>
              </div>
              <button
                className="outline-button"
                onClick={refreshAll}
                disabled={loadingIssues}
                type="button"
              >
                <Clock3 size={16} /> Refresh
              </button>
            </div>

            <div className="stats-grid">
              <StatCard
                label="Total issues"
                value={stats.total}
                icon={<ClipboardList size={18} />}
                tone="blue"
                note="All reported issues"
              />
              <StatCard
                label="High priority"
                value={stats.high}
                icon={<ArrowUpRight size={18} />}
                tone="red"
                note={`${stats.high_open} still open`}
              />
              <StatCard
                label="Open"
                value={stats.open}
                icon={<Clock3 size={18} />}
                tone="amber"
                note="Awaiting resolution"
              />
              <StatCard
                label="Resolved"
                value={stats.resolved}
                icon={<Check size={18} />}
                tone="green"
                note="Successfully closed"
              />
            </div>

            <section className="panel issues-panel">
              <div className="issues-toolbar">
                <div className="toolbar-title">
                  <h2>
                    Reports <span className="total-pill">{issues.length}</span>
                  </h2>
                  <p>Review, filter, and manage campus maintenance reports.</p>
                </div>

                <div className="toolbar-controls">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search title, description, or location…"
                      aria-label="Search reports"
                    />
                    {search && (
                      <button
                        className="clear-search"
                        onClick={() => setSearch("")}
                        aria-label="Clear search"
                        type="button"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <div className="filter-row">
                    <div className="filter-group">
                      <span className="filter-label">
                        <Filter size={14} /> Priority
                      </span>
                      {PRIORITY_FILTERS.map((filter) => (
                        <button
                          key={filter}
                          className={`filter-button ${
                            priorityFilter === filter ? "selected" : ""
                          }`}
                          onClick={() => setPriorityFilter(filter)}
                          type="button"
                        >
                          {filter}
                        </button>
                      ))}
                    </div>
                    <div className="filter-group">
                      <span className="filter-label">Status</span>
                      {STATUS_FILTERS.map((filter) => (
                        <button
                          key={filter}
                          className={`filter-button ${
                            statusFilter === filter ? "selected" : ""
                          }`}
                          onClick={() => setStatusFilter(filter)}
                          type="button"
                        >
                          {filter}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {loadError && (
                <div className="alert error-alert toolbar-alert" role="alert">
                  {loadError}
                  <button className="text-button" onClick={refreshAll} type="button">
                    Try again
                  </button>
                </div>
              )}

              {loadingIssues ? (
                <div className="skeleton-list" aria-label="Loading reports">
                  {[0, 1, 2].map((row) => (
                    <div className="skeleton-row" key={row}>
                      <span className="skeleton-bar wide" />
                      <span className="skeleton-bar" />
                      <span className="skeleton-bar short" />
                    </div>
                  ))}
                </div>
              ) : issues.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">
                    <ClipboardList size={21} />
                  </div>
                  <strong>No reports found</strong>
                  <span>
                    {hasActiveFilters
                      ? "Try clearing the filters or searching for something else."
                      : "There are no issues to display yet."}
                  </span>
                  {hasActiveFilters && (
                    <button className="outline-button" onClick={clearFilters} type="button">
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="issue-list">
                  {issues.map((issue) => (
                    <IssueCard
                      key={issue.id}
                      issue={issue}
                      busy={busyId === issue.id}
                      onOpen={setSelectedIssue}
                      onResolve={handleResolve}
                      onReopen={handleReopen}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              )}
            </section>
          </section>
        )}

        <footer className="page-footer">
          <span>CampusFix AI</span>
          <span>Helping your campus run better, together.</span>
          <span>
            Made for campus communities <span className="footer-heart">♥</span>
          </span>
        </footer>
      </main>

      <IssueDetail
        issue={selectedIssue}
        busy={selectedIssue ? busyId === selectedIssue.id : false}
        onClose={closeDetail}
        onResolve={handleResolve}
        onReopen={handleReopen}
        onDelete={handleDelete}
      />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
