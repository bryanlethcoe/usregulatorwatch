import type { AgencyCode, RecordType } from "@/lib/constants";

export type JsonRecord = Record<string, unknown>;

export type AgencyRow = {
  code: AgencyCode;
  display_name: string;
  short_name: string;
  source_url: string;
  license_attribution: string;
  record_count: number;
  facility_count: number;
  earliest_date: string | null;
  latest_date: string | null;
  last_refreshed_at: string;
  metadata: JsonRecord;
};

export type RecordRow = {
  id: string;
  agency: AgencyCode;
  record_type: RecordType;
  source_id: string;
  title: string;
  company_name: string | null;
  company_slug: string | null;
  facility_name: string | null;
  epa_frs_id: string | null;
  state: string | null;
  city: string | null;
  county: string | null;
  event_date: string | null;
  fatalities: number | null;
  injuries: number | null;
  reported_cost_usd: string | null;
  penalty_usd: string | null;
  status: string | null;
  summary: string | null;
  source_url: string | null;
  pdf_url: string | null;
  phmsawatch_url: string | null;
  metadata: JsonRecord;
  linked_agency_count?: number;
};

export type CompanyProfile = {
  company_slug: string;
  display_name: string;
  agencies: AgencyCode[];
  total_records: number;
  incident_count: number;
  enforcement_count: number;
  investigation_count: number;
  recommendation_count: number;
  notification_count: number;
  total_fatalities: number;
  total_injuries: number;
  total_reported_cost_usd: string;
  total_penalty_usd: string;
  latest_event_date: string | null;
  metadata: JsonRecord;
};

export type CrossAgencyLink = {
  id: string;
  record_a_id: string;
  record_b_id: string;
  agency_a: AgencyCode;
  agency_b: AgencyCode;
  confidence: "high" | "medium";
  date_diff_days: number;
  match_reason: string;
  metadata: JsonRecord;
  record_a: RecordRow;
  record_b: RecordRow;
};

export type OverallStats = {
  agency_count: number;
  total_records: number;
  total_injuries: number;
  total_companies: number;
  total_facilities: number;
  total_fatalities: number;
  total_penalty_usd: string;
  record_type_counts: Record<string, number>;
  total_reported_cost_usd: string;
  total_cross_agency_links: number;
};

export type AgencyStats = {
  code: AgencyCode;
  short_name: string;
  source_url: string;
  latest_date: string | null;
  display_name: string;
  record_count: number;
  earliest_date: string | null;
  facility_count: number;
  last_refreshed_at: string;
  license_attribution: string;
};

export type YearStats = {
  records: number;
  injuries: number;
  incidents: number;
  fatalities: number;
  enforcement: number;
  penalty_usd: string;
  investigations: number;
  reported_cost_usd: string;
};

export type StateStats = {
  records: number;
  injuries: number;
  incidents: number;
  fatalities: number;
  enforcement: number;
};

export type SiteStatsBundle = {
  overall: OverallStats | null;
  byAgency: AgencyStats[];
  byYear: Record<string, YearStats>;
  byState: Record<string, StateStats>;
  crossAgencySummary: Record<string, number>;
  updatedAt: string | null;
};
