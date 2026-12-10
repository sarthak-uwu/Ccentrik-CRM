const express = require("express");
const router = express.Router();
const { supabase } = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { generateApiKey } = require("../middleware/apiKeyAuth");

const BACKEND_URL = (process.env.BACKEND_URL || process.env.VERCEL_URL || "http://localhost:5000").replace(/\/$/, "");

function startOfTodayIST() {
  const now = new Date();
  const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  istNow.setUTCHours(0, 0, 0, 0);
  return new Date(istNow.getTime() - 5.5 * 60 * 60 * 1000).toISOString();
}

// GET /api/platform-enquiry-admin
router.get("/", authenticate, async (req, res) => {
  const { platform, form_type, status, country, search, date_from, date_to, page = 1, limit = 25, sort = "created_at", order = "desc" } = req.query;

  let q = supabase.from("platform_enquiries").select("*, assigned_profile:profiles!assigned_to(id,full_name,avatar_url)", { count: "exact" });
  if (platform && platform !== "all") q = q.eq("platform", platform);
  if (form_type) q = q.eq("source_form", form_type);
  if (status)   q = q.eq("status", status);
  if (country)  q = q.eq("country", country);
  if (date_from) q = q.gte("created_at", date_from);
  if (date_to)   q = q.lte("created_at", date_to);
  if (search)   q = q.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%,id.eq.${search}`);

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(200, Number(limit));
  q = q.order(sort, { ascending: order === "asc" }).range((pageNum - 1) * limitNum, pageNum * limitNum - 1);

  const { data, error, count } = await q;
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });
  res.json({ data, count });
});

// GET /api/platform-enquiry-admin/stats
router.get("/stats", authenticate, async (req, res) => {
  const { platform } = req.query;
  const base = () => {
    let q = supabase.from("platform_enquiries").select("id", { count: "exact", head: true });
    if (platform && platform !== "all") q = q.eq("platform", platform);
    return q;
  };

  try {
    const [total, global, infotech, newC, inProgress, resolved, today] = await Promise.all([
      base(),
      supabase.from("platform_enquiries").select("id", { count: "exact", head: true }).eq("platform", "global"),
      supabase.from("platform_enquiries").select("id", { count: "exact", head: true }).eq("platform", "infotech"),
      base().eq("status", "new"),
      base().in("status", ["in_progress", "contacted", "qualified"]),
      base().in("status", ["converted", "closed"]),
      base().gte("created_at", startOfTodayIST()),
    ]);

    res.json({
      total: total.count || 0,
      global: global.count || 0,
      infotech: infotech.count || 0,
      new: newC.count || 0,
      in_progress: inProgress.count || 0,
      resolved: resolved.count || 0,
      today: today.count || 0,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message, errors: [] });
  }
});

// GET /api/platform-enquiry-admin/:id
router.get("/:id", authenticate, async (req, res) => {
  const { data: enquiry, error } = await supabase
    .from("platform_enquiries")
    .select("*, assigned_profile:profiles!assigned_to(id,full_name,avatar_url,email)")
    .eq("id", req.params.id)
    .single();
  if (error || !enquiry) return res.status(404).json({ success: false, message: "Enquiry not found", errors: [] });

  const { data: activity } = await supabase
    .from("platform_enquiry_activity")
    .select("*, created_by_profile:profiles!created_by(id,full_name)")
    .eq("enquiry_id", req.params.id)
    .order("created_at", { ascending: false });

  res.json({ ...enquiry, activity: activity || [] });
});

// PATCH /api/platform-enquiry-admin/:id/status
router.patch("/:id/status", authenticate, async (req, res) => {
  const { status, note } = req.body;
  const VALID = ["new", "contacted", "in_progress", "qualified", "converted", "closed"];
  if (!VALID.includes(status)) return res.status(400).json({ success: false, message: "Invalid status", errors: [`status must be one of ${VALID.join(", ")}`] });

  const { data: current } = await supabase.from("platform_enquiries").select("status").eq("id", req.params.id).single();
  if (!current) return res.status(404).json({ success: false, message: "Enquiry not found", errors: [] });

  const { error } = await supabase.from("platform_enquiries").update({ status }).eq("id", req.params.id);
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });

  await supabase.from("platform_enquiry_activity").insert({
    enquiry_id: req.params.id, type: "status_change",
    from_value: current.status, to_value: status, note: note || null,
    created_by: req.profile.id,
  });

  res.json({ success: true });
});

// PATCH /api/platform-enquiry-admin/:id/assign
router.patch("/:id/assign", authenticate, async (req, res) => {
  const { assigned_to } = req.body;
  const { data: current } = await supabase.from("platform_enquiries").select("assigned_to").eq("id", req.params.id).single();
  if (!current) return res.status(404).json({ success: false, message: "Enquiry not found", errors: [] });

  const { error } = await supabase.from("platform_enquiries").update({ assigned_to: assigned_to || null }).eq("id", req.params.id);
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });

  await supabase.from("platform_enquiry_activity").insert({
    enquiry_id: req.params.id, type: "assignment",
    from_value: current.assigned_to, to_value: assigned_to || null,
    created_by: req.profile.id,
  });

  res.json({ success: true });
});

// POST /api/platform-enquiry-admin/:id/notes
router.post("/:id/notes", authenticate, async (req, res) => {
  const { note } = req.body;
  if (!note?.trim()) return res.status(400).json({ success: false, message: "Note is required", errors: [] });

  const { error } = await supabase.from("platform_enquiry_activity").insert({
    enquiry_id: req.params.id, type: "note", note: note.trim(), created_by: req.profile.id,
  });
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });
  res.status(201).json({ success: true });
});

// ─── Integrations (owner / sales_head only) ────────────────────────────────

router.get("/integrations/list", authenticate, authorize("owner", "sales_head"), async (req, res) => {
  const { data, error } = await supabase.from("platform_enquiry_integrations").select("*").order("platform");
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });
  res.json(data.map((row) => ({
    platform: row.platform,
    enabled: row.enabled,
    api_key_prefix: row.api_key_prefix,
    last_success_at: row.last_success_at,
    last_failure_at: row.last_failure_at,
    last_failure_reason: row.last_failure_reason,
    total_received: row.total_received,
    total_rejected: row.total_rejected,
    endpoint_url: `${BACKEND_URL}/api/platform-enquiries/${row.platform}`,
  })));
});

router.patch("/integrations/:platform", authenticate, authorize("owner", "sales_head"), async (req, res) => {
  const { enabled } = req.body;
  const { error } = await supabase
    .from("platform_enquiry_integrations")
    .update({ enabled: !!enabled })
    .eq("platform", req.params.platform);
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });
  res.json({ success: true });
});

router.post("/integrations/:platform/regenerate", authenticate, authorize("owner", "sales_head"), async (req, res) => {
  const { platform } = req.params;
  if (!["global", "infotech"].includes(platform)) return res.status(404).json({ success: false, message: "Unknown platform", errors: [] });

  const { rawKey, prefix, hash } = generateApiKey(platform);
  const { error } = await supabase
    .from("platform_enquiry_integrations")
    .update({ api_key_prefix: prefix, api_key_hash: hash, created_by: req.profile.id })
    .eq("platform", platform);
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });

  res.json({ success: true, api_key: rawKey });
});

router.get("/integrations/:platform/logs", authenticate, authorize("owner", "sales_head"), async (req, res) => {
  const { platform } = req.params;
  const { page = 1, limit = 25, status } = req.query;
  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Number(limit));

  let q = supabase.from("platform_enquiry_request_logs").select("*", { count: "exact" }).eq("platform", platform);
  if (status) q = q.eq("status", status);
  q = q.order("created_at", { ascending: false }).range((pageNum - 1) * limitNum, pageNum * limitNum - 1);

  const { data, error, count } = await q;
  if (error) return res.status(400).json({ success: false, message: error.message, errors: [] });
  res.json({ data, count });
});

router.post("/integrations/:platform/test", authenticate, authorize("owner", "sales_head"), async (req, res) => {
  const { data: integration, error } = await supabase
    .from("platform_enquiry_integrations")
    .select("enabled, api_key_hash, last_success_at, last_failure_at")
    .eq("platform", req.params.platform)
    .single();
  if (error || !integration) return res.status(404).json({ success: false, message: "Integration not found", errors: [] });

  const hasKey = integration.api_key_hash !== "unset";
  res.json({
    success: integration.enabled && hasKey,
    message: !hasKey
      ? "No API key generated yet"
      : !integration.enabled
        ? "Integration is disabled"
        : "Integration is configured and enabled",
    last_success_at: integration.last_success_at,
    last_failure_at: integration.last_failure_at,
  });
});

module.exports = router;
