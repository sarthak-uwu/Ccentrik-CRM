import { useState, useMemo, Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Search, X, ArrowUpDown, Settings, LayoutList, Globe,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { platformEnquiriesService } from "../../services/platformEnquiriesService";
import { PlatformBadge } from "../../components/SourceBadge";
import { COUNTRIES } from "../../constants/countries";
import SkeletonTable from "../../components/SkeletonTable";
import { ColumnToggle } from "../../components/TableControls";
import { ExpandChevron, ExpandedRow } from "../../components/ExpandableRow";
import PlatformEnquiryDetailPanel from "./PlatformEnquiryDetailPanel";
import PlatformEnquiryIntegrations from "./PlatformEnquiryIntegrations";
import { STATUS_CONFIG, StatusBadge, FORM_TYPE_LABELS } from "./platformEnquiryConstants";

const ADMIN_ROLES = ["owner", "sales_head"];

const FORM_TYPE_FILTERS = [
  { key: "",               label: "All Global Enquiries" },
  { key: "global_general", label: "General / Employer Enquiries" },
  { key: "global_hiring",  label: "Hiring Requirements Enquiries" },
];

const COLUMNS = [
  { key: "id",        label: "ENQUIRY ID", required: true },
  { key: "platform",  label: "PLATFORM",   required: true },
  { key: "form_type", label: "FORM TYPE" },
  { key: "name",      label: "NAME" },
  { key: "email",     label: "EMAIL" },
  { key: "phone",     label: "PHONE" },
  { key: "subject",   label: "INQUIRY TYPE / SUBJECT" },
  { key: "country",   label: "COUNTRY" },
  { key: "date",      label: "SUBMITTED" },
  { key: "status",    label: "STATUS" },
  { key: "assigned",  label: "ASSIGNED TO" },
];

const fmtDate = (d) => {
  if (!d) return "—";
  try { return new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
  catch { return d; }
};

function ToolbarPagination({ currentPage, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end   = Math.min(totalPages, start + 4);
  const pages = [];
  for (let i = start; i <= end; i++) pages.push(i);
  const b  = { height: 28, minWidth: 28, padding: "0 7px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--text-2)", cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: "inherit", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 0.12s" };
  const ba = { ...b, background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" };
  const bd = { ...b, opacity: 0.35, cursor: "not-allowed" };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
      <button style={currentPage === 1 ? bd : b} disabled={currentPage === 1} onClick={() => onChange(currentPage - 1)}>‹</button>
      {start > 1 && <span style={{ fontSize: 11, color: "var(--text-muted)", padding: "0 1px" }}>…</span>}
      {pages.map((p) => <button key={p} style={p === currentPage ? ba : b} onClick={() => onChange(p)}>{p}</button>)}
      {end < totalPages && <span style={{ fontSize: 11, color: "var(--text-muted)", padding: "0 1px" }}>…</span>}
      <button style={currentPage === totalPages ? bd : b} disabled={currentPage === totalPages} onClick={() => onChange(currentPage + 1)}>›</button>
    </div>
  );
}

function PlatformEnquiryStatsBar({ stats }) {
  const items = [
    { v: stats?.total ?? 0,       l: "total",        c: "var(--accent)" },
    { v: stats?.global ?? 0,      l: "ccentrik global",   c: "#8B5CF6" },
    { v: stats?.infotech ?? 0,    l: "ccentrik infotech", c: "#3B82F6" },
    { v: stats?.new ?? 0,         l: "new",          c: "#6B7280" },
    { v: stats?.in_progress ?? 0, l: "in progress",  c: "#F59E0B" },
    { v: stats?.resolved ?? 0,    l: "resolved",     c: "#10B981" },
    { v: stats?.today ?? 0,       l: "today",        c: "#EC4899" },
  ];
  return (
    <div style={{ display: "flex", alignItems: "center", padding: "7px 24px", borderBottom: "1px solid var(--border)", overflowX: "auto", gap: 0 }}>
      {items.map((s, i) => (
        <div key={s.l} style={{ display: "flex", alignItems: "baseline", gap: 5, padding: "2px 18px", flexShrink: 0, ...(i > 0 ? { borderLeft: "1px solid var(--border)" } : {}) }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: s.c, letterSpacing: "-0.03em" }}>{s.v}</span>
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.l}</span>
        </div>
      ))}
    </div>
  );
}

export default function PlatformEnquiry() {
  const { profile } = useAuth();
  const isAdmin = ADMIN_ROLES.includes(profile?.role);
  const [view, setView] = useState("dashboard"); // "dashboard" | "integrations"

  const [platform, setPlatform]   = useState("all");
  const [formType, setFormType]   = useState("");
  const [search, setSearch]       = useState("");
  const [status, setStatus]       = useState("");
  const [country, setCountry]     = useState("");
  const [dateFrom, setDateFrom]   = useState("");
  const [dateTo, setDateTo]       = useState("");
  const [page, setPage]           = useState(1);
  const [limit] = useState(25);
  const [sort, setSort]           = useState("created_at");
  const [order, setOrder]         = useState("desc");
  const [hiddenSet, setHiddenSet] = useState(new Set());
  const [expandedId, setExpandedId] = useState(null);

  const { data: stats } = useQuery({
    queryKey: ["pe-stats", platform],
    queryFn: () => platformEnquiriesService.getStats({ platform }),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["pe-list", platform, formType, search, status, country, dateFrom, dateTo, page, limit, sort, order],
    queryFn: () => platformEnquiriesService.getAll({ platform, formType, search, status, country, dateFrom, dateTo, page, limit, sort, order }),
    keepPreviousData: true,
  });

  const rows = data?.data || [];
  const count = data?.count || 0;
  const totalPages = Math.max(1, Math.ceil(count / limit));

  const clearFilters = () => { setSearch(""); setStatus(""); setCountry(""); setDateFrom(""); setDateTo(""); setFormType(""); setPage(1); };
  const toggleSort = (key) => {
    const col = key === "date" ? "created_at" : key;
    if (sort === col) setOrder((o) => (o === "asc" ? "desc" : "asc"));
    else { setSort(col); setOrder("asc"); }
  };

  const visibleColumns = useMemo(() => COLUMNS.filter((c) => c.required || !hiddenSet.has(c.key)), [hiddenSet]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* ── Page Header ── */}
      <div style={{ padding: "14px 24px 0", borderBottom: "1px solid var(--border)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.03em", display: "flex", alignItems: "center", gap: 8 }}>
              <Globe size={17} style={{ color: "var(--accent)" }} /> Platform Enquiry
            </h1>
            <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: "rgba(99,102,241,0.12)", color: "#6366F1", border: "1px solid rgba(99,102,241,0.18)" }}>
              {stats?.total ?? 0} total
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0, alignItems: "center" }}>
            {isAdmin && (
              <div style={{ display: "flex", background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 8, padding: 2, gap: 1 }}>
                {[{ v: "dashboard", icon: LayoutList, label: "Dashboard" }, { v: "integrations", icon: Settings, label: "API Integrations" }].map(({ v, icon: Icon, label }) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    title={label}
                    style={{
                      display: "flex", alignItems: "center", gap: 6,
                      background: view === v ? "var(--surface)" : "transparent",
                      border: view === v ? "1px solid var(--border)" : "1px solid transparent",
                      borderRadius: 6, padding: "5px 10px", cursor: "pointer",
                      color: view === v ? "var(--text)" : "var(--text-muted)",
                      boxShadow: view === v ? "var(--shadow-xs)" : "none",
                      fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                      transition: "all 0.14s",
                    }}
                  >
                    <Icon size={13} /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {view === "integrations" ? (
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
          <PlatformEnquiryIntegrations />
        </div>
      ) : (
        <>
          {/* ── Stats Bar ── */}
          <PlatformEnquiryStatsBar stats={stats} />

          {/* ── View Filter Tabs ── */}
          <div style={{ padding: "0 24px", display: "flex", alignItems: "center", gap: 0, borderBottom: "1px solid var(--border)", background: "var(--surface)" }}>
            <div style={{ display: "flex", gap: 0 }}>
              {[
                { key: "all",      label: "All Platforms" },
                { key: "global",   label: "Ccentrik Global" },
                { key: "infotech", label: "Ccentrik Infotech" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => { setPlatform(tab.key); if (tab.key === "infotech") setFormType(""); setPage(1); }}
                  style={{
                    padding: "10px 18px", border: "none", borderBottom: platform === tab.key ? "2px solid var(--accent)" : "2px solid transparent",
                    background: "transparent", color: platform === tab.key ? "var(--accent)" : "var(--text-muted)",
                    fontWeight: platform === tab.key ? 700 : 500, fontSize: 12.5, cursor: "pointer",
                    fontFamily: "inherit", transition: "all 0.15s",
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, paddingBottom: 2 }}>
              <PlatformBadge platform={platform} />
              <span style={{ fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap", marginLeft: 4 }}>{count} enquiries</span>
            </div>
          </div>

          {/* ── Toolbar ── */}
          <div style={{ padding: "8px 24px", display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid var(--border)", flexWrap: "wrap" }}>
            <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 280 }}>
              <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input className="crm-input" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name, email, phone, ID…" style={{ paddingLeft: 30, height: 34, fontSize: 12.5, width: "100%" }} />
            </div>

            {platform !== "infotech" && (
              <select className="crm-input" value={formType} onChange={(e) => { setFormType(e.target.value); setPage(1); }} style={{ height: 34, fontSize: 12.5, width: 200 }}>
                {FORM_TYPE_FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            )}

            <select className="crm-input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={{ height: 34, fontSize: 12.5, width: 150 }}>
              <option value="">All Statuses</option>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>

            <select className="crm-input" value={country} onChange={(e) => { setCountry(e.target.value); setPage(1); }} style={{ height: 34, fontSize: 12.5, width: 150 }}>
              <option value="">All Countries</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
            </select>

            <div style={{ flex: 1 }} />

            <ToolbarPagination currentPage={page} totalPages={totalPages} onChange={setPage} />

            <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", whiteSpace: "nowrap" }}>Date:</span>
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="crm-input" style={{ height: 34, fontSize: 12, width: 128 }} title="From date" />
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>—</span>
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="crm-input" style={{ height: 34, fontSize: 12, width: 128 }} title="To date" />
            {(search || status || country || dateFrom || dateTo || formType) && (
              <button type="button" onClick={clearFilters} className="btn-ghost" style={{ fontSize: 12, height: 32, padding: "0 10px", display: "flex", alignItems: "center", gap: 5, color: "#EF4444" }}>
                <X size={12} /> Clear
              </button>
            )}
            <ColumnToggle
              allColumns={COLUMNS}
              hiddenSet={hiddenSet}
              onToggle={(key) => setHiddenSet((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; })}
              onReset={() => setHiddenSet(new Set())}
            />
          </div>

          {/* ── Table ── */}
          <div style={{ flex: 1, overflowY: "auto", padding: "0 24px 24px" }}>
            {isLoading ? (
              <SkeletonTable cols={visibleColumns.length + 1} rows={9} />
            ) : rows.length === 0 ? (
              <div className="empty-state">
                <Globe size={40} />
                <h3>No enquiries yet</h3>
                <p>Enquiries submitted via the Ccentrik Global and Ccentrik Infotech websites will appear here automatically.</p>
              </div>
            ) : (
              <div className="card" style={{ overflow: "hidden" }}>
                <div className="crm-table-wrap">
                  <table className="crm-table">
                    <thead>
                      <tr>
                        <th style={{ width: 36 }} />
                        {visibleColumns.map((col) => (
                          <th key={col.key} onClick={() => toggleSort(col.key)} style={{ cursor: "pointer", userSelect: "none" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>{col.label}<ArrowUpDown size={10} /></span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const isExpanded = expandedId === row.id;
                        return (
                          <Fragment key={row.id}>
                            <tr>
                              <td style={{ width: 36, padding: "10px 8px" }}>
                                <ExpandChevron expanded={isExpanded} onClick={() => setExpandedId(isExpanded ? null : row.id)} />
                              </td>
                              {visibleColumns.map((col) => (
                                <td key={col.key}>
                                  {col.key === "id" && <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-2)", fontFamily: "monospace" }}>{row.id.slice(0, 8)}</span>}
                                  {col.key === "platform" && <PlatformBadge platform={row.platform} />}
                                  {col.key === "form_type" && <span style={{ fontSize: 12, color: "var(--text-2)" }}>{FORM_TYPE_LABELS[row.source_form] || "—"}</span>}
                                  {col.key === "name" && (row.full_name || "—")}
                                  {col.key === "email" && (row.email || "—")}
                                  {col.key === "phone" && (row.phone || "—")}
                                  {col.key === "subject" && (
                                    row.source_form === "global_hiring" ? (row.hiring_solution || "—")
                                    : row.source_form === "infotech_contact" ? (row.subject || row.inquiry_type || "—")
                                    : (row.company_size || "—")
                                  )}
                                  {col.key === "country" && (row.country || "—")}
                                  {col.key === "date" && fmtDate(row.created_at)}
                                  {col.key === "status" && <StatusBadge status={row.status} />}
                                  {col.key === "assigned" && (row.assigned_profile?.full_name || <span style={{ color: "var(--text-muted)" }}>Unassigned</span>)}
                                </td>
                              ))}
                            </tr>
                            {isExpanded && (
                              <ExpandedRow colSpan={visibleColumns.length + 1}>
                                <PlatformEnquiryDetailPanel enquiryId={row.id} />
                              </ExpandedRow>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
