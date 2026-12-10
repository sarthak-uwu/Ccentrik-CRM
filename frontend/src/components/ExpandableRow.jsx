import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp } from "lucide-react";

export function ExpandChevron({ expanded, onClick, title }) {
  return (
    <button
      type="button"
      title={title || (expanded ? "Collapse" : "Expand")}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: 22, height: 22, borderRadius: 6,
        background: expanded ? "var(--accent)" : "var(--surface-2)",
        border: "1px solid var(--border)",
        color: expanded ? "#fff" : "var(--text-muted)",
        cursor: "pointer", padding: 0, flexShrink: 0,
        transition: "background 0.12s, color 0.12s",
      }}
    >
      {expanded ? <ChevronUp size={13} strokeWidth={2.25} /> : <ChevronDown size={13} strokeWidth={2.25} />}
    </button>
  );
}

export function ExpandedRow({ colSpan, expanded = true, children }) {
  return (
    <tr style={{ cursor: "default" }}>
      <td colSpan={colSpan} style={{ padding: 0, border: "none" }}>
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              style={{ overflow: "hidden", background: "var(--surface-2)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}
            >
              <div style={{ padding: "16px 20px" }}>{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </td>
    </tr>
  );
}
