const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[\d\s+\-().]{7,20}$/;

const HIRING_SOLUTIONS = [
  "Not sure yet",
  "Corporation-to-Corporation",
  "Contract-to-Hire",
  "Contractual Staffing",
  "Permanent Recruitment",
  "Executive Search",
  "Staff Augmentation",
];

// Maps raw website-form field names -> normalized platform_enquiries columns.
// Keyed by source_form, not just platform — Ccentrik Global has two forms
// that both store under platform:'global'.
const SCHEMAS = {
  global_general: {
    platform: "global",
    required: ["work_email", "first_name", "last_name"],
    emailField: "work_email",
    phoneField: "phone_number",
    fieldMap: {
      work_email:      "email",
      first_name:      "first_name",
      last_name:       "last_name",
      company_size:    "company_size",
      country:         "country",
      company_website: "company_website",
      phone_number:    "phone",
    },
  },
  global_hiring: {
    platform: "global",
    required: ["name", "work_email", "company", "hiring_solution", "hiring_requirements"],
    emailField: "work_email",
    phoneField: "phone",
    fieldMap: {
      name:                "full_name",
      work_email:          "email",
      company:             "company",
      phone:               "phone",
      hiring_solution:     "hiring_solution",
      industry:            "industry",
      hiring_requirements: "hiring_requirements",
    },
  },
  infotech_contact: {
    platform: "infotech",
    required: ["name", "email"],
    emailField: "email",
    phoneField: "phone",
    fieldMap: {
      inquiry_type: "inquiry_type",
      country:      "country",
      name:         "full_name",
      email:        "email",
      phone:        "phone",
      subject:      "subject",
      message:      "message",
    },
  },
};

function validatePayload(sourceForm, body = {}) {
  const schema = SCHEMAS[sourceForm];
  const errors = [];

  for (const field of schema.required) {
    if (!body[field] || !String(body[field]).trim()) errors.push(`${field} is required`);
  }

  if (body[schema.emailField] && !EMAIL_RE.test(String(body[schema.emailField]).trim())) {
    errors.push(`${schema.emailField} is not a valid email address`);
  }

  if (body[schema.phoneField] && !PHONE_RE.test(String(body[schema.phoneField]).trim())) {
    errors.push(`${schema.phoneField} is not a valid phone number`);
  }

  if (sourceForm === "global_hiring" && body.hiring_solution && !HIRING_SOLUTIONS.includes(body.hiring_solution)) {
    errors.push(`hiring_solution must be one of: ${HIRING_SOLUTIONS.join(", ")}`);
  }

  if (errors.length) return { valid: false, errors };

  const mapped = {};
  const additional = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === "platform" || key === "source_form" || key === "external_enquiry_id") continue;
    const column = schema.fieldMap[key];
    if (column) mapped[column] = value;
    else additional[key] = value;
  }

  if (sourceForm === "global_general") {
    mapped.full_name = [mapped.first_name, mapped.last_name].filter(Boolean).join(" ").trim();
  }

  return { valid: true, errors: [], mapped, additional, platform: schema.platform };
}

module.exports = { validatePayload, SCHEMAS, HIRING_SOLUTIONS };
