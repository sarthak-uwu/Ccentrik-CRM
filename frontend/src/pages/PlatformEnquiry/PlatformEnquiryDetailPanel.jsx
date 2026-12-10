import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Mail, Phone, Globe2, Building2, MapPin, FileText, MessageSquare,
  User, Clock, Send,
} from "lucide-react";
import { platformEnquiriesService } from "../../services/platformEnquiriesService";
import { teamService } from "../../services/teamService";
import { STATUS_CONFIG } from "./platformEnquiryConstants";

function InfoRow({ icon: Icon, label, value, isLink }) {
  if (!value) return null;
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "6px 0" }}>
      <Icon size={13} style={{ color: "var(--text-muted)", marginTop: 2, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>{label}</div>
        {isLink ? (
          <a href={value.startsWith("http") ? value : `https://${value}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "#3B82F6" }}>{value}</a>
        ) : (
          <div style={{ fontSize: 13, color: "var(--text)", wordBreak: "break-word" }}>{value}</div>
        )}
      </div>
    </div>
  );
}

// Rendered inline inside an ExpandedRow for the clicked enquiry — no drawer/portal.
export default function PlatformEnquiryDetailPanel({ enquiryId }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");

  const { data: enquiry, isLoading } = useQuery({
    queryKey: ["pe-detail", enquiryId],
    queryFn: () => platformEnquiriesService.getById(enquiryId),
  });

  const { data: team } = useQuery({ queryKey: ["team-members"], queryFn: () => teamService.getAll() });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["pe-detail", enquiryId] });
    queryClient.invalidateQueries({ queryKey: ["pe-list"] });
    queryClient.invalidateQueries({ queryKey: ["pe-stats"] });
  };

  const statusMutation = useMutation({
    mutationFn: (status) => platformEnquiriesService.updateStatus(enquiryId, status),
    onSuccess: () => { toast.success("Status updated"); invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const assignMutation = useMutation({
    mutationFn: (assignedTo) => platformEnquiriesService.assign(enquiryId, assignedTo),
    onSuccess: () => { toast.success("Assignment updated"); invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const noteMutation = useMutation({
    mutationFn: (text) => platformEnquiriesService.addNote(enquiryId, text),
    onSuccess: () => { toast.success("Note added"); setNote(""); invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading || !enquiry) {
    return <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</div>;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 0.9fr", gap: 24 }}>
      {/* Column 1 — platform-specific fields */}
      <div>
        {enquiry.source_form === "global_general" && (
          <>
            <InfoRow icon={User} label="Contact" value={`${enquiry.first_name || ""} ${enquiry.last_name || ""}`.trim()} />
            <InfoRow icon={Mail} label="Work Email" value={enquiry.email} />
            <InfoRow icon={Phone} label="Phone Number" value={enquiry.phone} />
            <InfoRow icon={Building2} label="Company Size" value={enquiry.company_size} />
            <InfoRow icon={Globe2} label="Company Website" value={enquiry.company_website} isLink />
            <InfoRow icon={MapPin} label="Country" value={enquiry.country} />
          </>
        )}
        {enquiry.source_form === "global_hiring" && (
          <>
            <InfoRow icon={User} label="Your Name" value={enquiry.full_name} />
            <InfoRow icon={Mail} label="Work Email" value={enquiry.email} />
            <InfoRow icon={Building2} label="Company" value={enquiry.company} />
            <InfoRow icon={Phone} label="Phone" value={enquiry.phone} />
            <InfoRow icon={FileText} label="Hiring Solution" value={enquiry.hiring_solution} />
            <InfoRow icon={Building2} label="Industry" value={enquiry.industry} />
            <InfoRow icon={MessageSquare} label="Hiring Requirements / Expected Timeline" value={enquiry.hiring_requirements} />
          </>
        )}
        {enquiry.source_form === "infotech_contact" && (
          <>
            <InfoRow icon={User} label="Name" value={enquiry.full_name} />
            <InfoRow icon={Mail} label="Email" value={enquiry.email} />
            <InfoRow icon={Phone} label="Phone" value={enquiry.phone} />
            <InfoRow icon={FileText} label="Inquiry Type" value={enquiry.inquiry_type} />
            <InfoRow icon={MapPin} label="Country" value={enquiry.country} />
            <InfoRow icon={MessageSquare} label="Subject" value={enquiry.subject} />
            <InfoRow icon={FileText} label="Message" value={enquiry.message} />
          </>
        )}
      </div>

      {/* Column 2 — status / assignment / notes */}
      <div>
        <div>
          <label className="crm-label">Status</label>
          <select className="crm-input" value={enquiry.status} onChange={(e) => statusMutation.mutate(e.target.value)} style={{ height: 34, fontSize: 13 }}>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>

        <div style={{ marginTop: 12 }}>
          <label className="crm-label">Assigned To</label>
          <select className="crm-input" value={enquiry.assigned_to || ""} onChange={(e) => assignMutation.mutate(e.target.value)} style={{ height: 34, fontSize: 13 }}>
            <option value="">Unassigned</option>
            {(team || []).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </select>
        </div>

        <div style={{ marginTop: 12 }}>
          <label className="crm-label">Add Note</label>
          <div style={{ display: "flex", gap: 6 }}>
            <textarea className="crm-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note…" style={{ flex: 1, fontSize: 13, resize: "vertical" }} />
            <button className="btn-primary" disabled={!note.trim()} onClick={() => noteMutation.mutate(note.trim())} style={{ height: "auto", padding: "0 12px" }}>
              <Send size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Column 3 — activity history */}
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Activity History</div>
        {(enquiry.activity || []).length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No activity yet</div>
        ) : enquiry.activity.map((a) => (
          <div key={a.id} style={{ display: "flex", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
            <Clock size={12} style={{ color: "var(--text-muted)", marginTop: 2, flexShrink: 0 }} />
            <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>
              {a.type === "created" && "Enquiry received"}
              {a.type === "status_change" && `Status changed: ${a.from_value || "—"} → ${a.to_value}`}
              {a.type === "assignment" && `Assigned to ${a.to_value ? (team || []).find((m) => m.id === a.to_value)?.full_name || "a user" : "nobody"}`}
              {a.type === "note" && `Note: ${a.note}`}
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 2 }}>
                {a.created_by_profile?.full_name || "System"} · {new Date(a.created_at).toLocaleString("en-IN")}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
