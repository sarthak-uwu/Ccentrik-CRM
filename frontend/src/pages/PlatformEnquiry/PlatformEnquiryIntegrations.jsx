import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Copy, RefreshCw, Power, Check, AlertTriangle } from "lucide-react";
import { platformEnquiriesService } from "../../services/platformEnquiriesService";
import { PlatformBadge } from "../../components/SourceBadge";

function IntegrationCard({ integration, onToggle, onRegenerate }) {
  const [copied, setCopied] = useState(false);

  const copyEndpoint = () => {
    navigator.clipboard.writeText(integration.endpoint_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <PlatformBadge platform={integration.platform} />
        <button
          onClick={() => onToggle(integration.platform, !integration.enabled)}
          className={integration.enabled ? "btn-secondary" : "btn-primary"}
          style={{ height: 28, padding: "0 10px", fontSize: 11.5, display: "flex", alignItems: "center", gap: 5 }}
        >
          <Power size={11} /> {integration.enabled ? "Enabled" : "Disabled"}
        </button>
      </div>

      <div>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Endpoint URL</div>
        <div style={{ display: "flex", gap: 6 }}>
          <code style={{ flex: 1, fontSize: 11.5, padding: "6px 10px", background: "var(--surface-2)", borderRadius: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {integration.endpoint_url}
          </code>
          <button onClick={copyEndpoint} className="btn-secondary" style={{ height: "auto", padding: "0 8px" }}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
      </div>

      <div style={{ fontSize: 12 }}>
        <div style={{ color: "var(--text-muted)" }}>Total Received</div>
        <div style={{ color: "var(--text-2)", fontWeight: 700, fontSize: 15 }}>{integration.total_received}</div>
      </div>

      <button onClick={() => onRegenerate(integration.platform)} className="btn-secondary" style={{ height: 32, fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
        <RefreshCw size={12} /> Regenerate Credentials
      </button>
    </div>
  );
}

function NewKeyModal({ apiKey, onClose }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" style={{ maxWidth: 480 }}>
        <div style={{ padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#F59E0B", fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
            <AlertTriangle size={15} /> This key will not be shown again
          </div>
          <code style={{ display: "block", wordBreak: "break-all", padding: "10px 12px", background: "var(--surface-2)", borderRadius: 8, fontSize: 12.5, marginBottom: 14 }}>{apiKey}</code>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="btn-secondary"
              style={{ flex: 1, height: 36 }}
              onClick={() => { navigator.clipboard.writeText(apiKey); setCopied(true); }}
            >
              {copied ? "Copied!" : "Copy Key"}
            </button>
            <button className="btn-primary" style={{ flex: 1, height: 36 }} onClick={onClose}>Done</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PlatformEnquiryIntegrations() {
  const queryClient = useQueryClient();
  const [newKey, setNewKey] = useState(null);

  const { data: integrations, isLoading } = useQuery({
    queryKey: ["pe-integrations"],
    queryFn: () => platformEnquiriesService.getIntegrations(),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ platform, enabled }) => platformEnquiriesService.toggleIntegration(platform, enabled),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["pe-integrations"] }); },
    onError: (e) => toast.error(e.message),
  });

  const regenMutation = useMutation({
    mutationFn: (platform) => platformEnquiriesService.regenerateCredential(platform),
    onSuccess: (res) => { setNewKey(res.api_key); queryClient.invalidateQueries({ queryKey: ["pe-integrations"] }); },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <div style={{ color: "var(--text-muted)" }}>Loading integrations…</div>;

  return (
    <div>
      <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 16 }}>
        Manage per-website API credentials. Each website authenticates with its own key via the <code>x-api-key</code> header.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
        {(integrations || []).map((i) => (
          <IntegrationCard
            key={i.platform}
            integration={i}
            onToggle={(platform, enabled) => toggleMutation.mutate({ platform, enabled })}
            onRegenerate={(platform) => { if (window.confirm("Regenerate this credential? The current key will stop working immediately.")) regenMutation.mutate(platform); }}
          />
        ))}
      </div>

      {newKey && <NewKeyModal apiKey={newKey} onClose={() => setNewKey(null)} />}
    </div>
  );
}
