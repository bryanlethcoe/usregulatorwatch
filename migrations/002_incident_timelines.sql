-- Additive incident-to-enforcement timeline tables.
-- Source agency rows are not truncated, reloaded, deleted, or updated.

CREATE TABLE IF NOT EXISTS incident_timelines (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  operator_name TEXT,
  city TEXT,
  state TEXT,
  start_date DATE,
  latest_date DATE,
  overall_status TEXT NOT NULL CHECK (overall_status IN ('open', 'closed')),
  item_count INTEGER NOT NULL,
  agency_count INTEGER NOT NULL,
  agencies TEXT[] NOT NULL,
  reported_total_cost_usd NUMERIC,
  penalty_usd NUMERIC,
  search_text TEXT NOT NULL,
  search_tsv TSVECTOR,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS incident_timeline_items (
  timeline_id TEXT NOT NULL REFERENCES incident_timelines(id),
  item_key TEXT NOT NULL,
  sort_date DATE,
  agency TEXT NOT NULL,
  item_type TEXT NOT NULL,
  status TEXT,
  item_open BOOLEAN NOT NULL,
  title TEXT NOT NULL,
  href TEXT NOT NULL,
  match_method TEXT NOT NULL,
  confidence TEXT NOT NULL,
  match_label TEXT NOT NULL,
  reported_cost_usd NUMERIC,
  penalty_usd NUMERIC,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (timeline_id, item_key)
);

CREATE TABLE IF NOT EXISTS incident_timeline_members (
  member_key TEXT PRIMARY KEY,
  timeline_id TEXT NOT NULL REFERENCES incident_timelines(id)
);

CREATE TABLE IF NOT EXISTS incident_timeline_links (
  id TEXT PRIMARY KEY,
  timeline_id TEXT NOT NULL REFERENCES incident_timelines(id),
  from_key TEXT NOT NULL,
  to_key TEXT NOT NULL,
  link_type TEXT NOT NULL,
  confidence TEXT NOT NULL,
  match_label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incident_timeline_stats (
  key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incident_timelines_latest
  ON incident_timelines (latest_date DESC NULLS LAST, id);
CREATE INDEX IF NOT EXISTS idx_incident_timelines_state
  ON incident_timelines (state);
CREATE INDEX IF NOT EXISTS idx_incident_timelines_status
  ON incident_timelines (overall_status);
CREATE INDEX IF NOT EXISTS idx_incident_timelines_search
  ON incident_timelines USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_incident_timeline_items_timeline
  ON incident_timeline_items (timeline_id, sort_date, item_key);
CREATE INDEX IF NOT EXISTS idx_incident_timeline_members_timeline
  ON incident_timeline_members (timeline_id);
CREATE INDEX IF NOT EXISTS idx_incident_timeline_links_type
  ON incident_timeline_links (link_type, confidence);
