const crypto = require("crypto");
const { supabase } = require("../config/db");

// Hash with plain SHA-256: the secret is a high-entropy generated API key
// (not a user password), so a slow hash (bcrypt/argon2) buys nothing here.
function hashKey(rawKey) {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

function generateApiKey(platform) {
  const prefix = platform === "global" ? "pek_glb_" : "pek_ift_";
  const rawKey = prefix + crypto.randomBytes(24).toString("base64url");
  return { rawKey, prefix: rawKey.slice(0, 12), hash: hashKey(rawKey) };
}

function timingSafeEqualHex(hexA, hexB) {
  const a = Buffer.from(hexA, "hex");
  const b = Buffer.from(hexB, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Factory middleware — the platform is fixed by which route mounts it,
// never trusted from client-supplied input.
function requirePlatformApiKey(platform) {
  return async (req, res, next) => {
    const apiKey = req.headers["x-api-key"];
    if (!apiKey) {
      return res.status(401).json({ success: false, message: "Missing API key", errors: ["x-api-key header is required"] });
    }

    const { data: integration, error } = await supabase
      .from("platform_enquiry_integrations")
      .select("id, enabled, api_key_hash")
      .eq("platform", platform)
      .single();

    if (error || !integration) {
      return res.status(500).json({ success: false, message: "Integration not configured", errors: [] });
    }
    if (!integration.enabled) {
      return res.status(403).json({ success: false, message: "This integration is currently disabled", errors: [] });
    }
    if (integration.api_key_hash === "unset" || !timingSafeEqualHex(hashKey(apiKey), integration.api_key_hash)) {
      return res.status(401).json({ success: false, message: "Invalid API key", errors: [] });
    }

    req.integration = { platform, id: integration.id };
    next();
  };
}

module.exports = { requirePlatformApiKey, generateApiKey, hashKey };
