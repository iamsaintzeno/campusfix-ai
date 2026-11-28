import { useEffect } from "react";
import { Check, MapPin, RotateCcw, Trash2, X } from "lucide-react";

import { formatDateTime, timeAgo } from "../utils/format";
import PriorityBadge from "./PriorityBadge";

export default function IssueDetail({
  issue,
  busy,
  onClose,
  onResolve,
  onReopen,
  onDelete,
}) {
  useEffect(() => {
    function handleKey(event) {
      if (event.key === "Escape") onClose();
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  if (!issue) return null;

  const isOpen = issue.status === "Open";

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-detail-title"
      >
        <header className="modal-header">
          <div>
            <div className="eyebrow">REPORT #{issue.id}</div>
            <h2 id="issue-detail-title">{issue.title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close details" type="button">
            <X size={18} />
          </button>
        </header>

        <div className="modal-badges">
          <PriorityBadge priority={issue.priority} />
          <span className="category-chip">{issue.category}</span>
          <span className={`status-pill ${issue.status.toLowerCase()}`}>
            <span className={`status-dot ${issue.status.toLowerCase()}`} />
            {issue.status}
          </span>
        </div>

        <p className="modal-description">{issue.description}</p>

        <div className="modal-summary">
          <span>AI SUMMARY</span>
          <p>{issue.summary}</p>
        </div>

        <dl className="modal-meta">
          <div>
            <dt>Location</dt>
            <dd>
              <MapPin size={14} />
              {issue.location}
            </dd>
          </div>
          <div>
            <dt>Reported</dt>
            <dd>
              {formatDateTime(issue.created_at)}{" "}
              <small>({timeAgo(issue.created_at)})</small>
            </dd>
          </div>
          <div>
            <dt>Resolved</dt>
            <dd>
              {issue.resolved_at
                ? `${formatDateTime(issue.resolved_at)} (${timeAgo(issue.resolved_at)})`
                : "Not yet resolved"}
            </dd>
          </div>
        </dl>

        <footer className="modal-actions">
          <button
            className="outline-button danger-outline"
            onClick={() => onDelete(issue)}
            disabled={busy}
            type="button"
          >
            <Trash2 size={15} />
            Delete
          </button>
          <div className="modal-actions-right">
            {isOpen ? (
              <button
                className="primary-button modal-primary"
                onClick={() => onResolve(issue)}
                disabled={busy}
                type="button"
              >
                <Check size={16} />
                {busy ? "Saving…" : "Mark resolved"}
              </button>
            ) : (
              <button
                className="primary-button modal-primary"
                onClick={() => onReopen(issue)}
                disabled={busy}
                type="button"
              >
                <RotateCcw size={16} />
                {busy ? "Saving…" : "Reopen issue"}
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
