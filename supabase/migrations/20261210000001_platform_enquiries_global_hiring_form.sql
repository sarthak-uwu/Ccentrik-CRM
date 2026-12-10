-- Adds support for Ccentrik Global's second enquiry form (Hiring Requirements)
-- without treating it as a separate platform. `source_form` distinguishes which
-- of the website's forms produced the row; `platform` stays 'global' for both.

ALTER TABLE platform_enquiries
  ADD COLUMN IF NOT EXISTS source_form         text,
  ADD COLUMN IF NOT EXISTS company             text,
  ADD COLUMN IF NOT EXISTS hiring_solution     text,
  ADD COLUMN IF NOT EXISTS industry            text,
  ADD COLUMN IF NOT EXISTS hiring_requirements text;

-- Backfill existing rows so every row has a source_form.
UPDATE platform_enquiries
SET source_form = CASE platform
  WHEN 'global'   THEN 'global_general'
  WHEN 'infotech' THEN 'infotech_contact'
END
WHERE source_form IS NULL;

ALTER TABLE platform_enquiries
  ADD CONSTRAINT platform_enquiries_source_form_check
  CHECK (source_form IN ('global_general', 'global_hiring', 'infotech_contact'));

ALTER TABLE platform_enquiries
  ALTER COLUMN source_form SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_platform_enquiries_source_form ON platform_enquiries(source_form);
