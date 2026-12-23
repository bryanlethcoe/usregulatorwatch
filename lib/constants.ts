export const PAGE_SIZE = 10;

export const VERIFIED_AGENCIES = ["CSB", "EPA_RMP", "BSEE", "NTSB", "PHMSA"] as const;
export const ALL_AGENCIES = [...VERIFIED_AGENCIES, "NRC"] as const;

export type AgencyCode = (typeof ALL_AGENCIES)[number];
export type AgencyFilter = "verified" | AgencyCode;

export const RECORD_TYPES = [
  "incident",
  "enforcement",
  "investigation",
  "recommendation",
  "notification",
] as const;

export type RecordType = (typeof RECORD_TYPES)[number];

export const AGENCY_META: Record<
  AgencyCode,
  { shortName: string; displayName: string; href: string; pillClass: string }
> = {
  CSB: {
    shortName: "CSB",
    displayName: "U.S. Chemical Safety and Hazard Investigation Board",
    href: "/agencies/csb",
    pillClass: "agency-csb",
  },
  EPA_RMP: {
    shortName: "EPA RMP",
    displayName: "EPA Risk Management Program",
    href: "/agencies/epa-rmp",
    pillClass: "agency-epa",
  },
  BSEE: {
    shortName: "BSEE",
    displayName: "Bureau of Safety and Environmental Enforcement",
    href: "/agencies/bsee",
    pillClass: "agency-bsee",
  },
  NTSB: {
    shortName: "NTSB Pipeline",
    displayName: "National Transportation Safety Board (Pipeline)",
    href: "/agencies/ntsb",
    pillClass: "agency-ntsb",
  },
  PHMSA: {
    shortName: "PHMSA",
    displayName: "Pipeline and Hazardous Materials Safety Administration",
    href: "/agencies/phmsa",
    pillClass: "agency-phmsa",
  },
  NRC: {
    shortName: "NRC",
    displayName: "National Response Center",
    href: "/agencies/nrc",
    pillClass: "agency-nrc",
  },
};

export const AGENCY_SLUGS: Record<string, AgencyCode> = {
  csb: "CSB",
  "epa-rmp": "EPA_RMP",
  epa_rmp: "EPA_RMP",
  bsee: "BSEE",
  ntsb: "NTSB",
  phmsa: "PHMSA",
  nrc: "NRC",
};

export const AGENCY_PAIRS = [
  { value: "CSB_EPA_RMP", a: "CSB", b: "EPA_RMP", label: "CSB ↔ EPA RMP" },
  { value: "CSB_PHMSA", a: "CSB", b: "PHMSA", label: "CSB ↔ PHMSA" },
  { value: "NTSB_PHMSA", a: "NTSB", b: "PHMSA", label: "NTSB ↔ PHMSA" },
  { value: "NRC_PHMSA", a: "NRC", b: "PHMSA", label: "NRC ↔ PHMSA" },
  { value: "CSB_NRC", a: "CSB", b: "NRC", label: "CSB ↔ NRC" },
  { value: "EPA_RMP_NRC", a: "EPA_RMP", b: "NRC", label: "EPA RMP ↔ NRC" },
  { value: "NRC_NTSB", a: "NRC", b: "NTSB", label: "NRC ↔ NTSB" },
  { value: "CSB_NTSB", a: "CSB", b: "NTSB", label: "CSB ↔ NTSB" },
  { value: "EPA_RMP_PHMSA", a: "EPA_RMP", b: "PHMSA", label: "EPA RMP ↔ PHMSA" },
] as const;

export const US_STATES = [
  "AK", "AL", "AR", "AS", "AZ", "CA", "CO", "CT", "DC", "DE", "FL", "GA", "GU",
  "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN",
  "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK",
  "OR", "PA", "PR", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VI", "VT", "WA",
  "WI", "WV", "WY",
] as const;

export const SITE_NAME = "US Regulator Watch";
export const SITE_URL = "https://usregulatorwatch.com";
export const RSS_PATH = "/rss.xml";
export const RSS_ITEM_LIMIT = 20;

// FERC records are not loaded on this desk. PHMSA agency pills go to
// phmsawatch.com, so the FERC regulator link goes to the sister site.
export const FERC_WATCH_HOME = "https://fercwatch.com";
