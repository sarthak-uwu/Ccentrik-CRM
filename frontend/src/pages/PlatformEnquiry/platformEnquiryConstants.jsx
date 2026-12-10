export const STATUS_CONFIG = {
  new:         { label: "New",         color: "#6B7280" },
  contacted:   { label: "Contacted",   color: "#3B82F6" },
  in_progress: { label: "In Progress", color: "#6366F1" },
  qualified:   { label: "Qualified",   color: "#8B5CF6" },
  converted:   { label: "Converted",   color: "#10B981" },
  closed:      { label: "Closed",      color: "#9CA3AF" },
};

export function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.new;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 99, background: `${cfg.color}14`, color: cfg.color, border: `1px solid ${cfg.color}30`, whiteSpace: "nowrap" }}>
      {cfg.label}
    </span>
  );
}

export const FORM_TYPE_LABELS = {
  global_general:   "Global – Employer Enquiry",
  global_hiring:    "Global – Hiring Requirements",
  infotech_contact: "Infotech – Contact Enquiry",
};

export const HIRING_SOLUTIONS = [
  "Not sure yet",
  "Corporation-to-Corporation",
  "Contract-to-Hire",
  "Contractual Staffing",
  "Permanent Recruitment",
  "Executive Search",
  "Staff Augmentation",
];
