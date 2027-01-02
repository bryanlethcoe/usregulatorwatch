-- Populate additive cross-agency profile tables from live source rows.
-- Safe to re-run: writes only the new tables created by 002_cross_agency_profiles.sql.

SET statement_timeout = 0;
SET work_mem = '256MB';

DELETE FROM company_osha_matches;
DELETE FROM company_epa_facilities;
DELETE FROM company_epa_cases;
DELETE FROM company_tri_facilities;
DELETE FROM company_cross_agency_rollups;
DELETE FROM parent_osha_matches;
DELETE FROM parent_epa_cases;
DELETE FROM parent_cross_agency_rollups;
DELETE FROM cross_agency_match_coverage;

DROP TABLE IF EXISTS urw_company_match_names;
DROP TABLE IF EXISTS urw_company_match_locations;
DROP TABLE IF EXISTS urw_osha_name_keys;
DROP TABLE IF EXISTS urw_osha_candidates;
DROP TABLE IF EXISTS urw_company_rmp_ids;
DROP TABLE IF EXISTS urw_parent_company_slugs;

CREATE TEMP TABLE urw_company_match_names AS
SELECT DISTINCT company_slug, urw_normalize_org_name(display_name) AS norm_name, 'company_profile'::text AS name_source
FROM company_profiles
WHERE urw_normalize_org_name(display_name) IS NOT NULL
UNION
SELECT DISTINCT company_slug, urw_normalize_org_name(name), 'facility'
FROM facilities
WHERE company_slug IS NOT NULL AND urw_normalize_org_name(name) IS NOT NULL
UNION
SELECT DISTINCT company_slug, urw_normalize_org_name(company_name), 'record'
FROM records
WHERE company_slug IS NOT NULL AND urw_normalize_org_name(company_name) IS NOT NULL
UNION
SELECT DISTINCT company_slug, urw_normalize_org_name(facility_name), 'record_facility'
FROM records
WHERE company_slug IS NOT NULL AND urw_normalize_org_name(facility_name) IS NOT NULL;

CREATE INDEX ON urw_company_match_names (norm_name);
CREATE INDEX ON urw_company_match_names (company_slug);

CREATE TEMP TABLE urw_company_match_locations AS
SELECT DISTINCT company_slug, urw_normalize_place(city) AS city_norm, upper(btrim(state::text)) AS state_code
FROM records
WHERE company_slug IS NOT NULL
  AND city IS NOT NULL
  AND state IS NOT NULL
  AND urw_normalize_place(city) IS NOT NULL
UNION
SELECT DISTINCT company_slug, urw_normalize_place(city), upper(btrim(state::text))
FROM facilities
WHERE company_slug IS NOT NULL
  AND city IS NOT NULL
  AND state IS NOT NULL
  AND urw_normalize_place(city) IS NOT NULL;

CREATE INDEX ON urw_company_match_locations (company_slug, city_norm, state_code);

CREATE TEMP TABLE urw_osha_name_keys AS
SELECT
  activity_nr,
  estab_name,
  site_city,
  site_state,
  open_date,
  urw_normalize_org_name(estab_name) AS norm_name,
  urw_normalize_place(site_city) AS city_norm,
  upper(btrim(site_state)) AS state_code
FROM osha_inspections
WHERE estab_name IS NOT NULL;

CREATE INDEX ON urw_osha_name_keys (norm_name);
CREATE INDEX ON urw_osha_name_keys (norm_name, city_norm, state_code);

CREATE TEMP TABLE urw_osha_candidates AS
SELECT
  n.company_slug,
  o.activity_nr,
  o.estab_name,
  o.site_city,
  o.site_state,
  o.open_date,
  CASE
    WHEN loc.company_slug IS NOT NULL THEN 'high'
    ELSE 'uncertain'
  END AS confidence
FROM urw_osha_name_keys o
JOIN urw_company_match_names n ON n.norm_name = o.norm_name
LEFT JOIN urw_company_match_locations loc
  ON loc.company_slug = n.company_slug
 AND loc.city_norm = o.city_norm
 AND loc.state_code = o.state_code
WHERE o.norm_name IS NOT NULL;

CREATE INDEX ON urw_osha_candidates (confidence, activity_nr);
CREATE INDEX ON urw_osha_candidates (company_slug);

-- Keep only unique high-confidence name + city/state matches.
INSERT INTO company_osha_matches (
  company_slug, activity_nr, estab_name, site_city, site_state, open_date, match_method, confidence
)
SELECT
  MIN(c.company_slug),
  c.activity_nr,
  MIN(c.estab_name),
  MIN(c.site_city),
  MIN(c.site_state),
  MIN(c.open_date),
  'normalized_name_city_state',
  'high'
FROM urw_osha_candidates c
WHERE c.confidence = 'high'
GROUP BY c.activity_nr
HAVING COUNT(DISTINCT c.company_slug) = 1;

CREATE TEMP TABLE urw_company_rmp_ids AS
SELECT DISTINCT company_slug, epa_frs_id AS rmp_id
FROM records
WHERE company_slug IS NOT NULL AND epa_frs_id IS NOT NULL
UNION
SELECT DISTINCT company_slug, epa_frs_id
FROM facilities
WHERE company_slug IS NOT NULL AND epa_frs_id IS NOT NULL;

INSERT INTO company_epa_facilities (
  company_slug, registry_id, fac_name, city, state, match_method, confidence
)
SELECT DISTINCT ON (r.company_slug, l.registry_id)
  r.company_slug,
  l.registry_id,
  COALESCE(f.fac_name, l.primary_name),
  COALESCE(f.fac_city, l.city_name),
  COALESCE(f.fac_state, l.state_code),
  'rmp_frs_program_link',
  'high'
FROM urw_company_rmp_ids r
JOIN epa_frs_program_links l
  ON l.pgm_sys_acrnm = 'RMP' AND l.pgm_sys_id = r.rmp_id
LEFT JOIN epa_frs_facilities f ON f.registry_id = l.registry_id
WHERE l.registry_id IS NOT NULL
ORDER BY r.company_slug, l.registry_id, f.fac_name NULLS LAST;

INSERT INTO company_epa_facilities (
  company_slug, registry_id, fac_name, city, state, match_method, confidence
)
SELECT DISTINCT ON (l.company_slug, l.registry_id)
  l.company_slug,
  l.registry_id,
  COALESCE(f.fac_name, c.frs_facility_name, c.tri_facility_name),
  COALESCE(f.fac_city, c.city),
  COALESCE(f.fac_state, c.state),
  'tri_parent_registry',
  l.confidence
FROM parent_company_phase1_links l
LEFT JOIN parent_company_crosswalk c ON c.registry_id = l.registry_id
LEFT JOIN epa_frs_facilities f ON f.registry_id = l.registry_id
WHERE l.entity_type = 'company_profile'
  AND l.registry_id IS NOT NULL
  AND l.confidence IN ('high', 'medium')
  AND l.company_slug IS NOT NULL
ON CONFLICT (company_slug, registry_id) DO NOTHING;

INSERT INTO company_epa_cases (
  company_slug, activity_id, case_name, case_number, fiscal_year, status, penalty_usd, match_method, confidence
)
SELECT DISTINCT ON (f.company_slug, e.activity_id)
  f.company_slug,
  e.activity_id,
  e.case_name,
  e.case_number,
  e.fiscal_year,
  e.activity_status_desc,
  e.total_penalty_assessed_amt,
  'frs_registry',
  'high'
FROM company_epa_facilities f
JOIN epa_case_facilities cf ON cf.registry_id = f.registry_id
JOIN epa_case_enforcements e ON e.activity_id = cf.activity_id
ORDER BY f.company_slug, e.activity_id, e.fiscal_year DESC NULLS LAST;

INSERT INTO company_tri_facilities (
  company_slug, trifd, registry_id, facility_name, city, state, latest_reporting_year, parent_name, match_method, confidence
)
SELECT DISTINCT ON (f.company_slug, c.trifd)
  f.company_slug,
  c.trifd,
  c.registry_id,
  COALESCE(c.frs_facility_name, c.tri_facility_name),
  c.city,
  c.state,
  c.latest_reporting_year,
  c.rollup_parent_co_name,
  'frs_registry',
  'high'
FROM company_epa_facilities f
JOIN parent_company_crosswalk c ON c.registry_id = f.registry_id
ORDER BY f.company_slug, c.trifd, c.latest_reporting_year DESC NULLS LAST;

INSERT INTO company_tri_facilities (
  company_slug, trifd, registry_id, facility_name, city, state, latest_reporting_year, parent_name, match_method, confidence
)
SELECT DISTINCT ON (f.company_slug, t.trifd)
  f.company_slug,
  t.trifd,
  t.frs_id,
  t.facility_name,
  t.city,
  t.st,
  t.reporting_year,
  COALESCE(t.standard_parent_co_name, t.parent_co_name),
  'frs_registry',
  'high'
FROM company_epa_facilities f
JOIN epa_tri_releases t ON t.frs_id = f.registry_id
WHERE t.trifd IS NOT NULL
ORDER BY f.company_slug, t.trifd, t.reporting_year DESC
ON CONFLICT (company_slug, trifd) DO NOTHING;

DROP TABLE IF EXISTS urw_osha_penalties;
CREATE TEMP TABLE urw_osha_penalties AS
SELECT m.activity_nr, COALESCE(SUM(v.current_penalty), 0) AS penalty_usd
FROM (
  SELECT DISTINCT activity_nr FROM company_osha_matches
) m
LEFT JOIN osha_violations v
  ON v.activity_nr = m.activity_nr
 AND COALESCE(v.delete_flag, '') <> 'X'
GROUP BY m.activity_nr;

CREATE INDEX ON urw_osha_penalties (activity_nr);

CREATE TEMP TABLE urw_parent_company_slugs AS
SELECT DISTINCT p.slug AS parent_slug, unnest(p.phase1_company_slugs) AS company_slug
FROM parent_company_rollups p
WHERE p.phase1_company_slugs IS NOT NULL
UNION
SELECT DISTINCT r.slug, l.entity_id
FROM parent_company_phase1_links l
JOIN parent_company_rollups r ON r.rollup_parent_co_name = l.rollup_parent_co_name
WHERE l.entity_type = 'company_profile'
  AND l.confidence IN ('high', 'medium');

INSERT INTO parent_osha_matches (
  parent_slug, activity_nr, estab_name, site_city, site_state, open_date, match_method, confidence
)
SELECT DISTINCT ON (s.parent_slug, m.activity_nr)
  s.parent_slug,
  m.activity_nr,
  m.estab_name,
  m.site_city,
  m.site_state,
  m.open_date,
  'linked_company_name_city_state',
  'high'
FROM urw_parent_company_slugs s
JOIN company_osha_matches m ON m.company_slug = s.company_slug
ORDER BY s.parent_slug, m.activity_nr, m.open_date DESC NULLS LAST;

INSERT INTO parent_epa_cases (
  parent_slug, activity_id, case_name, case_number, fiscal_year, status, penalty_usd, match_method, confidence
)
SELECT DISTINCT ON (p.slug, e.activity_id)
  p.slug,
  e.activity_id,
  e.case_name,
  e.case_number,
  e.fiscal_year,
  e.activity_status_desc,
  e.total_penalty_assessed_amt,
  'tri_frs_registry',
  'high'
FROM parent_company_rollups p
JOIN parent_company_crosswalk c ON c.rollup_parent_co_name = p.rollup_parent_co_name
JOIN epa_case_facilities cf ON cf.registry_id = c.registry_id
JOIN epa_case_enforcements e ON e.activity_id = cf.activity_id
WHERE c.registry_id IS NOT NULL
ORDER BY p.slug, e.activity_id, e.fiscal_year DESC NULLS LAST;

INSERT INTO parent_epa_cases (
  parent_slug, activity_id, case_name, case_number, fiscal_year, status, penalty_usd, match_method, confidence
)
SELECT DISTINCT ON (s.parent_slug, c.activity_id)
  s.parent_slug,
  c.activity_id,
  c.case_name,
  c.case_number,
  c.fiscal_year,
  c.status,
  c.penalty_usd,
  'linked_company_frs_registry',
  'high'
FROM urw_parent_company_slugs s
JOIN company_epa_cases c ON c.company_slug = s.company_slug
ORDER BY s.parent_slug, c.activity_id
ON CONFLICT (parent_slug, activity_id) DO NOTHING;

-- Company rollup payloads
INSERT INTO company_cross_agency_rollups (company_slug, display_name, payload)
SELECT
  p.company_slug,
  p.display_name,
  jsonb_build_object(
    'stage1', jsonb_build_object(
      'agencies', to_jsonb(p.agencies),
      'total_records', p.total_records,
      'incident_count', p.incident_count,
      'enforcement_count', p.enforcement_count,
      'investigation_count', p.investigation_count,
      'notification_count', p.notification_count,
      'total_fatalities', p.total_fatalities,
      'total_injuries', p.total_injuries,
      'total_reported_cost_usd', p.total_reported_cost_usd::text,
      'total_penalty_usd', p.total_penalty_usd::text,
      'latest_event_date', p.latest_event_date::text,
      'agency_counts', COALESCE(p.metadata->'agency_counts', '{}'::jsonb)
    ),
    'parent', (
      SELECT jsonb_build_object(
        'slug', r.slug,
        'name', l.rollup_parent_co_name,
        'confidence', l.confidence,
        'match_method', l.match_method,
        'latest_reporting_year', r.latest_reporting_year
      )
      FROM parent_company_phase1_links l
      JOIN parent_company_rollups r ON r.rollup_parent_co_name = l.rollup_parent_co_name
      WHERE l.entity_type = 'company_profile'
        AND l.entity_id = p.company_slug
        AND l.confidence IN ('high', 'medium')
      LIMIT 1
    ),
    'related_companies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('slug', cp.company_slug, 'name', cp.display_name) ORDER BY cp.total_records DESC)
      FROM parent_company_phase1_links self
      JOIN parent_company_phase1_links other
        ON other.entity_type = 'company_profile'
       AND other.rollup_parent_co_name = self.rollup_parent_co_name
       AND other.entity_id <> p.company_slug
       AND other.confidence IN ('high', 'medium')
      JOIN company_profiles cp ON cp.company_slug = other.entity_id
      WHERE self.entity_type = 'company_profile'
        AND self.entity_id = p.company_slug
        AND self.confidence IN ('high', 'medium')
    ), '[]'::jsonb),
    'osha', jsonb_build_object(
      'inspection_count', COALESCE(osha.inspection_count, 0),
      'penalty_usd', COALESCE(osha.penalty_usd, 0)::text,
      'match_label', 'Name/address match',
      'recent', COALESCE(osha.recent, '[]'::jsonb)
    ),
    'epa_frs', jsonb_build_object(
      'facility_count', COALESCE(frs.facility_count, 0),
      'recent', COALESCE(frs.recent, '[]'::jsonb)
    ),
    'epa_icis', jsonb_build_object(
      'case_count', COALESCE(icis.case_count, 0),
      'penalty_usd', COALESCE(icis.penalty_usd, 0)::text,
      'recent', COALESCE(icis.recent, '[]'::jsonb)
    ),
    'epa_tri', jsonb_build_object(
      'facility_count', COALESCE(tri.facility_count, 0),
      'recent', COALESCE(tri.recent, '[]'::jsonb)
    ),
    'epa_rmp', jsonb_build_object(
      'record_count', COALESCE((p.metadata->'agency_counts'->>'EPA_RMP')::int, 0)
    )
  )
FROM company_profiles p
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int AS inspection_count,
    COALESCE((
      SELECT SUM(pen.penalty_usd)
      FROM company_osha_matches m2
      JOIN urw_osha_penalties pen ON pen.activity_nr = m2.activity_nr
      WHERE m2.company_slug = p.company_slug
    ), 0) AS penalty_usd,
    (
      SELECT jsonb_agg(item ORDER BY item->>'open_date' DESC NULLS LAST)
      FROM (
        SELECT jsonb_build_object(
          'activity_nr', m.activity_nr,
          'estab_name', m.estab_name,
          'site_city', m.site_city,
          'site_state', m.site_state,
          'open_date', m.open_date,
          'match_label', 'Name/address match'
        ) AS item
        FROM company_osha_matches m
        WHERE m.company_slug = p.company_slug
        ORDER BY m.open_date DESC NULLS LAST, m.activity_nr
        LIMIT 5
      ) recent_rows
    ) AS recent
  FROM company_osha_matches m
  WHERE m.company_slug = p.company_slug
) osha ON true
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int AS facility_count,
    (
      SELECT jsonb_agg(item)
      FROM (
        SELECT jsonb_build_object(
          'registry_id', f.registry_id,
          'fac_name', f.fac_name,
          'city', f.city,
          'state', f.state
        ) AS item
        FROM company_epa_facilities f
        WHERE f.company_slug = p.company_slug
        ORDER BY f.fac_name NULLS LAST, f.registry_id
        LIMIT 5
      ) recent_rows
    ) AS recent
  FROM company_epa_facilities f
  WHERE f.company_slug = p.company_slug
) frs ON true
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int AS case_count,
    COALESCE(SUM(c.penalty_usd), 0) AS penalty_usd,
    (
      SELECT jsonb_agg(item)
      FROM (
        SELECT jsonb_build_object(
          'activity_id', c.activity_id,
          'case_name', c.case_name,
          'case_number', c.case_number,
          'fiscal_year', c.fiscal_year,
          'status', c.status,
          'penalty_usd', c.penalty_usd::text
        ) AS item
        FROM company_epa_cases c
        WHERE c.company_slug = p.company_slug
        ORDER BY c.fiscal_year DESC NULLS LAST, c.activity_id
        LIMIT 5
      ) recent_rows
    ) AS recent
  FROM company_epa_cases c
  WHERE c.company_slug = p.company_slug
) icis ON true
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int AS facility_count,
    (
      SELECT jsonb_agg(item)
      FROM (
        SELECT jsonb_build_object(
          'trifd', t.trifd,
          'registry_id', t.registry_id,
          'facility_name', t.facility_name,
          'city', t.city,
          'state', t.state,
          'latest_reporting_year', t.latest_reporting_year,
          'parent_name', t.parent_name
        ) AS item
        FROM company_tri_facilities t
        WHERE t.company_slug = p.company_slug
        ORDER BY t.latest_reporting_year DESC NULLS LAST, t.trifd
        LIMIT 5
      ) recent_rows
    ) AS recent
  FROM company_tri_facilities t
  WHERE t.company_slug = p.company_slug
) tri ON true;

INSERT INTO parent_cross_agency_rollups (parent_slug, rollup_parent_co_name, payload)
SELECT
  p.slug,
  p.rollup_parent_co_name,
  jsonb_build_object(
    'latest_reporting_year', p.latest_reporting_year,
    'facility_count', p.facility_count,
    'phase1_record_count', p.phase1_record_count,
    'related_companies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('slug', cp.company_slug, 'name', cp.display_name, 'records', cp.total_records) ORDER BY cp.total_records DESC)
      FROM urw_parent_company_slugs s
      JOIN company_profiles cp ON cp.company_slug = s.company_slug
      WHERE s.parent_slug = p.slug
    ), '[]'::jsonb),
    'phase1_agencies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'agency', agency,
        'record_count', record_count,
        'penalty_usd', penalty_usd::text,
        'reported_cost_usd', reported_cost_usd::text
      ) ORDER BY agency)
      FROM (
        SELECT
          r.agency,
          COUNT(*)::int AS record_count,
          COALESCE(SUM(r.penalty_usd), 0) AS penalty_usd,
          COALESCE(SUM(r.reported_cost_usd), 0) AS reported_cost_usd
        FROM parent_company_phase1_links l
        JOIN records r ON r.id = l.entity_id
        WHERE l.entity_type = 'record'
          AND l.rollup_parent_co_name = p.rollup_parent_co_name
          AND l.confidence IN ('high', 'medium')
        GROUP BY r.agency
      ) agency_rows
    ), '[]'::jsonb),
    'osha', jsonb_build_object(
      'inspection_count', COALESCE(osha.inspection_count, 0),
      'penalty_usd', COALESCE(osha.penalty_usd, 0)::text,
      'match_label', 'Name/address match',
      'recent', COALESCE(osha.recent, '[]'::jsonb)
    ),
    'epa_icis', jsonb_build_object(
      'case_count', COALESCE(icis.case_count, 0),
      'penalty_usd', COALESCE(icis.penalty_usd, 0)::text,
      'recent', COALESCE(icis.recent, '[]'::jsonb)
    ),
    'epa_frs', jsonb_build_object(
      'facility_count', p.facility_count
    ),
    'epa_tri', jsonb_build_object(
      'facility_count', p.tri_facility_count
    )
  )
FROM parent_company_rollups p
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int AS inspection_count,
    COALESCE((
      SELECT SUM(pen.penalty_usd)
      FROM parent_osha_matches m2
      JOIN urw_osha_penalties pen ON pen.activity_nr = m2.activity_nr
      WHERE m2.parent_slug = p.slug
    ), 0) AS penalty_usd,
    (
      SELECT jsonb_agg(item)
      FROM (
        SELECT jsonb_build_object(
          'activity_nr', m.activity_nr,
          'estab_name', m.estab_name,
          'site_city', m.site_city,
          'site_state', m.site_state,
          'open_date', m.open_date,
          'match_label', 'Name/address match'
        ) AS item
        FROM parent_osha_matches m
        WHERE m.parent_slug = p.slug
        ORDER BY m.open_date DESC NULLS LAST, m.activity_nr
        LIMIT 5
      ) recent_rows
    ) AS recent
  FROM parent_osha_matches m
  WHERE m.parent_slug = p.slug
) osha ON true
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int AS case_count,
    COALESCE(SUM(c.penalty_usd), 0) AS penalty_usd,
    (
      SELECT jsonb_agg(item)
      FROM (
        SELECT jsonb_build_object(
          'activity_id', c.activity_id,
          'case_name', c.case_name,
          'case_number', c.case_number,
          'fiscal_year', c.fiscal_year,
          'status', c.status,
          'penalty_usd', c.penalty_usd::text
        ) AS item
        FROM parent_epa_cases c
        WHERE c.parent_slug = p.slug
        ORDER BY c.fiscal_year DESC NULLS LAST, c.activity_id
        LIMIT 5
      ) recent_rows
    ) AS recent
  FROM parent_epa_cases c
  WHERE c.parent_slug = p.slug
) icis ON true;

INSERT INTO cross_agency_match_coverage (key, payload)
SELECT
  'summary',
  jsonb_build_object(
    'generated_at', now()::text,
    'stage1_records', (SELECT COUNT(*) FROM records),
    'company_profiles', (SELECT COUNT(*) FROM company_profiles),
    'tri_record_links', (SELECT COUNT(*) FROM parent_company_phase1_links WHERE entity_type = 'record'),
    'tri_company_links', (SELECT COUNT(*) FROM parent_company_phase1_links WHERE entity_type = 'company_profile'),
    'tri_record_coverage_pct', ROUND(100.0 * (SELECT COUNT(*) FROM parent_company_phase1_links WHERE entity_type = 'record') / NULLIF((SELECT COUNT(*) FROM records), 0), 1),
    'tri_company_coverage_pct', ROUND(100.0 * (SELECT COUNT(*) FROM parent_company_phase1_links WHERE entity_type = 'company_profile') / NULLIF((SELECT COUNT(*) FROM company_profiles), 0), 1),
    'bsee_investigations', (SELECT COUNT(*) FROM records WHERE agency = 'BSEE' AND record_type = 'investigation'),
    'bsee_investigations_without_operator', (SELECT COUNT(*) FROM records WHERE agency = 'BSEE' AND record_type = 'investigation' AND (company_slug IS NULL OR company_slug = '')),
    'ntsb_records', (SELECT COUNT(*) FROM records WHERE agency = 'NTSB'),
    'ntsb_with_company_name', (SELECT COUNT(*) FROM records WHERE agency = 'NTSB' AND company_name IS NOT NULL AND btrim(company_name) <> ''),
    'osha_inspections', (SELECT COUNT(*) FROM osha_inspections),
    'osha_name_only_candidates', (SELECT COUNT(*) FROM urw_osha_candidates),
    'osha_name_only_distinct_inspections', (SELECT COUNT(DISTINCT activity_nr) FROM urw_osha_candidates),
    'osha_high_confidence_matches', (SELECT COUNT(*) FROM company_osha_matches),
    'osha_high_confidence_companies', (SELECT COUNT(DISTINCT company_slug) FROM company_osha_matches),
    'osha_uncertain_excluded', (SELECT COUNT(*) FROM urw_osha_candidates WHERE confidence = 'uncertain'),
    'osha_ambiguous_high_excluded', (
      SELECT COUNT(*) FROM (
        SELECT activity_nr
        FROM urw_osha_candidates
        WHERE confidence = 'high'
        GROUP BY activity_nr
        HAVING COUNT(DISTINCT company_slug) > 1
      ) ambiguous
    ),
    'epa_frs_company_links', (SELECT COUNT(*) FROM company_epa_facilities),
    'epa_icis_company_links', (SELECT COUNT(*) FROM company_epa_cases),
    'epa_tri_company_links', (SELECT COUNT(*) FROM company_tri_facilities),
    'parent_osha_matches', (SELECT COUNT(*) FROM parent_osha_matches),
    'parent_epa_cases', (SELECT COUNT(*) FROM parent_epa_cases)
  );
