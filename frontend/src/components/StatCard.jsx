import { ArrowDownRight, ArrowUpRight, Check } from "lucide-react";

export default function StatCard({ label, value, icon, tone, note }) {
  const NoteIcon = tone === "red" ? ArrowUpRight : tone === "green" ? Check : ArrowDownRight;

  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className={`stat-note ${tone === "red" ? "urgent-note" : ""}`}>
        <NoteIcon size={13} />
        {note}
      </div>
    </div>
  );
}
