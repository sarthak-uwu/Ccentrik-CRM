const express = require("express");
const router = express.Router();
const { supabase } = require("../config/db");
const { requirePlatformApiKey } = require("../middleware/apiKeyAuth");
const { validatePayload } = require("../utils/platformEnquiryValidation");

async function logRequest({ platform, status, httpStatus, errorMessage, enquiryId, req }) {
  try {
    await supabase.from("platform_enquiry_request_logs").insert({
      platform,
      status,
      http_status: httpStatus,
      error_message: errorMessage || null,
      enquiry_id: enquiryId || null,
      source_ip: req.ip,
      request_body: req.body,
    });
  } catch { /* logging must never block the response */ }
}

async function bumpIntegrationCounter(integrationId, field, extra = {}) {
  try {
    const { data } = await supabase
      .from("platform_enquiry_integrations")
      .select(field)
      .eq("id", integrationId)
      .single();
    await supabase
      .from("platform_enquiry_integrations")
      .update({ [field]: (data?.[field] || 0) + 1, ...extra })
      .eq("id", integrationId);
  } catch { /* best-effort */ }
}

async function handleIngest(sourceForm, req, res) {
  const validation = validatePayload(sourceForm, req.body);
  const platform = validation.platform || req.integration.platform;

  if (!validation.valid) {
    await logRequest({ platform, status: "rejected", httpStatus: 400, errorMessage: validation.errors.join("; "), req });
    await bumpIntegrationCounter(req.integration.id, "total_rejected");
    return res.status(400).json({ success: false, message: "Validation failed", errors: validation.errors });
  }

  const externalId = req.body.external_enquiry_id || null;

  try {
    if (externalId) {
      const { data: existing } = await supabase
        .from("platform_enquiries")
        .select("id")
        .eq("platform", platform)
        .eq("external_enquiry_id", externalId)
        .maybeSingle();
      if (existing) {
        await logRequest({ platform, status: "success", httpStatus: 201, enquiryId: existing.id, req });
        return res.status(201).json({ success: true, message: "Enquiry received", enquiry_id: existing.id, platform });
      }
    }

    const { data: inserted, error } = await supabase
      .from("platform_enquiries")
      .insert({
        platform,
        source_form: sourceForm,
        external_enquiry_id: externalId,
        ...validation.mapped,
        additional_fields: validation.additional,
        raw_payload: req.body,
        source_ip: req.ip,
        user_agent: req.headers["user-agent"] || null,
        status: "new",
      })
      .select("id")
      .single();

    if (error) throw error;

    supabase.from("platform_enquiry_activity").insert({
      enquiry_id: inserted.id,
      type: "created",
      to_value: "new",
    }).then(() => {}).catch(() => {});

    await bumpIntegrationCounter(req.integration.id, "total_received", { last_success_at: new Date().toISOString() });
    await logRequest({ platform, status: "success", httpStatus: 201, enquiryId: inserted.id, req });

    return res.status(201).json({ success: true, message: "Enquiry received", enquiry_id: inserted.id, platform });
  } catch (err) {
    try {
      await supabase.from("platform_enquiry_integrations")
        .update({ last_failure_at: new Date().toISOString(), last_failure_reason: err.message })
        .eq("id", req.integration.id);
    } catch { /* best-effort */ }
    await logRequest({ platform, status: "error", httpStatus: 500, errorMessage: err.message, req });
    return res.status(500).json({ success: false, message: "Internal error processing enquiry", errors: [] });
  }
}

router.post("/global",                      requirePlatformApiKey("global"),   (req, res) => handleIngest("global_general", req, res));
router.post("/global/hiring-requirements",   requirePlatformApiKey("global"),   (req, res) => handleIngest("global_hiring", req, res));
router.post("/infotech",                     requirePlatformApiKey("infotech"), (req, res) => handleIngest("infotech_contact", req, res));

// Connectivity check for the external site's own integration testing — no DB write.
router.get("/:platform/ping", (req, res, next) => {
  const { platform } = req.params;
  if (!["global", "infotech"].includes(platform)) return res.status(404).json({ success: false, message: "Unknown platform", errors: [] });
  return requirePlatformApiKey(platform)(req, res, next);
}, (req, res) => {
  res.json({ success: true, message: "Connection OK", platform: req.integration.platform });
});

module.exports = router;
