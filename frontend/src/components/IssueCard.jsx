import { Check, MapPin, RotateCcw, Trash2 } from "lucide-react";

import { formatDateTime, timeAgo } from "../utils/format";
import PriorityBadge from "./PriorityBadge";

export default function IssueCard({ issue, busy, onOpen, onResolve, onReopen, onDelete }) {
  const isOpen = issue.status === "Open";

  function handleKeyDown(event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen(issue);
    }
  }

  return (
    <article
      className="issue-row issue-card"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(issue)}
      onKeyDown={handleKeyDown}
      aria-label={`View report ${issue.id}: ${issue.title}`}
    >
      <div className="issue-main">
        <div className="issue-title-line">
          <h3>{issue.title}</h3>
          <PriorityBadge priority={issue.priority} />
          <span className={`status-pill ${issue.status.toLowerCase()}`}>
            <span className={`status-dot ${issue.status.toLowerCase()}`} />
            {issue.status}
          </span>
        </div>
        <p className="issue-summary">{issue.summary}</p>
        <div className="issue-meta">
          <span>
            <MapPin size={14} />
            {issue.location}
          </span>
          <span className="meta-divider" />
          <span className="category-label">{issue.category}</span>
          <span className="meta-divider" />
          <span title={formatDateTime(issue.created_at)}>
            Reported {timeAgo(issue.created_at)}
          </span>
          {issue.resolved_at && (
            <>
              <span className="meta-divider" />
              <span title={formatDateTime(issue.resolved_at)}>
                Resolved {timeAgo(issue.resolved_at)}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="issue-actions" onClick={(event) => event.stopPropagation()}>
        {isOpen ? (
          <button
            className="resolve-button"
            onClick={() => onResolve(issue)}
            disabled={busy}
            type="button"
          >
            <Check size={15} />
            {busy ? "Saving…" : "Mark resolved"}
          </button>
        ) : (
          <button
            className="reopen-button"
            onClick={() => onReopen(issue)}
            disabled={busy}
            type="button"
          >
            <RotateCcw size={15} />
            {busy ? "Saving…" : "Reopen"}
          </button>
        )}
        <button
          className="icon-button danger"
          aria-label={`Delete report ${issue.id}`}
          onClick={() => onDelete(issue)}
          disabled={busy}
          type="button"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </article>
  );
}
