import React from "react";
const icons = { success: "✓", info: "ⓘ", warning: "⚠", danger: "!" };
export default function StatusBadge({
  status,
  label,
}: {
  status: keyof typeof icons;
  label: string;
}) {
  return (
    <span
      className="ah-badge"
      style={{
        backgroundColor: `var(--ah-${status}-soft)`,
        color: `var(--ah-${status})`,
      }}
    >
      <span aria-hidden>{icons[status]}</span>
      {label}
    </span>
  );
}
