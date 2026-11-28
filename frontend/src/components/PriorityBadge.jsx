export default function PriorityBadge({ priority }) {
  return (
    <span className={`priority-badge ${priority.toLowerCase()}`}>
      <i />
      {priority}
    </span>
  );
}
