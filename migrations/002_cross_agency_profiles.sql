-- Additive cross-agency company and parent profile tables.
-- Does not alter, truncate, reload, or delete existing source rows.

CREATE OR REPLACE FUNCTION urw_normalize_org_name(input text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  cleaned text;
  parts text[];
  suffixes text[] := ARRAY[
    'incorporated','inc','llc','corp','corporation','company','co',
    'ltd','limited','lp','llp','plc','pllc','pc','pa','na'
  ];
BEGIN
  IF input IS NULL OR btrim(input) = '' THEN
    RETURN NULL;
  END IF;
  cleaned := lower(input);
  cleaned := replace(cleaned, '&', ' and ');
  cleaned := regexp_replace(cleaned, '[^a-z0-9]+', ' ', 'g');
  cleaned := btrim(regexp_replace(cleaned, '\s+', ' ', 'g'));
  cleaned := regexp_replace(cleaned, '\mu s a\M', 'usa', 'g');
  cleaned := regexp_replace(cleaned, '\mu s\M', 'us', 'g');
  parts := regexp_split_to_array(cleaned, '\s+');
  WHILE coalesce(array_length(parts, 1), 0) > 1 AND parts[array_length(parts, 1)] = ANY (suffixes) LOOP
    parts := parts[1:array_length(parts, 1) - 1];
  END LOOP;
  IF coalesce(array_length(parts, 1), 0) > 1 AND parts[1] = 'the' THEN
    parts := parts[2:array_length(parts, 1)];
  END IF;
  cleaned := array_to_string(parts, ' ');
  IF cleaned IS NULL OR cleaned = '' THEN
    RETURN NULL;
  END IF;
  RETURN cleaned;
END;
$$;

CREATE OR REPLACE FUNCTION urw_normalize_place(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(btrim(regexp_replace(regexp_replace(lower(coalesce(input, '')), '[^a-z0-9]+', ' ', 'g'), '\s+', ' ', 'g')), '');
$$;

CREATE TABLE IF NOT EXISTS company_osha_matches (
  company_slug text NOT NULL,
  activity_nr text NOT NULL,
  estab_name text,
  site_city text,
  site_state text,
  open_date text,
  match_method text NOT NULL,
  confidence text NOT NULL,
  PRIMARY KEY (company_slug, activity_nr)
);

CREATE INDEX IF NOT EXISTS idx_company_osha_matches_slug_date
  ON company_osha_matches (company_slug, open_date DESC NULLS LAST, activity_nr);

CREATE TABLE IF NOT EXISTS company_epa_facilities (
  company_slug text NOT NULL,
  registry_id text NOT NULL,
  fac_name text,
  city text,
  state text,
  match_method text NOT NULL,
  confidence text NOT NULL,
  PRIMARY KEY (company_slug, registry_id)
);

CREATE INDEX IF NOT EXISTS idx_company_epa_facilities_slug
  ON company_epa_facilities (company_slug, fac_name, registry_id);

CREATE TABLE IF NOT EXISTS company_epa_cases (
  company_slug text NOT NULL,
  activity_id text NOT NULL,
  case_name text,
  case_number text,
  fiscal_year numeric,
  status text,
  penalty_usd numeric,
  match_method text NOT NULL,
  confidence text NOT NULL,
  PRIMARY KEY (company_slug, activity_id)
);

CREATE INDEX IF NOT EXISTS idx_company_epa_cases_slug
  ON company_epa_cases (company_slug, fiscal_year DESC NULLS LAST, activity_id);

CREATE TABLE IF NOT EXISTS company_tri_facilities (
  company_slug text NOT NULL,
  trifd text NOT NULL,
  registry_id text,
  facility_name text,
  city text,
  state text,
  latest_reporting_year integer,
  parent_name text,
  match_method text NOT NULL,
  confidence text NOT NULL,
  PRIMARY KEY (company_slug, trifd)
);

CREATE INDEX IF NOT EXISTS idx_company_tri_facilities_slug
  ON company_tri_facilities (company_slug, latest_reporting_year DESC NULLS LAST, trifd);

CREATE TABLE IF NOT EXISTS company_cross_agency_rollups (
  company_slug text PRIMARY KEY,
  display_name text NOT NULL,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS parent_osha_matches (
  parent_slug text NOT NULL,
  activity_nr text NOT NULL,
  estab_name text,
  site_city text,
  site_state text,
  open_date text,
  match_method text NOT NULL,
  confidence text NOT NULL,
  PRIMARY KEY (parent_slug, activity_nr)
);

CREATE INDEX IF NOT EXISTS idx_parent_osha_matches_slug_date
  ON parent_osha_matches (parent_slug, open_date DESC NULLS LAST, activity_nr);

CREATE TABLE IF NOT EXISTS parent_epa_cases (
  parent_slug text NOT NULL,
  activity_id text NOT NULL,
  case_name text,
  case_number text,
  fiscal_year numeric,
  status text,
  penalty_usd numeric,
  match_method text NOT NULL,
  confidence text NOT NULL,
  PRIMARY KEY (parent_slug, activity_id)
);

CREATE INDEX IF NOT EXISTS idx_parent_epa_cases_slug
  ON parent_epa_cases (parent_slug, fiscal_year DESC NULLS LAST, activity_id);

CREATE TABLE IF NOT EXISTS parent_cross_agency_rollups (
  parent_slug text PRIMARY KEY,
  rollup_parent_co_name text NOT NULL,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cross_agency_match_coverage (
  key text PRIMARY KEY,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
