export const NO_OUTCOME_LABEL = "No outcome reported";
export const INDIVIDUAL_NAME_LABEL = "Individual named in the source file";
export const DOJ_PAGE_SIZE = 25;
export const EPA_OUTCOMES_YEAR_START = 1990;

export const EPA_STATUTE_LABELS: Record<string, string> = {
  CAA: "Clean Air Act",
  CWA: "Clean Water Act",
  FIFRA: "FIFRA",
  SDWA: "Safe Drinking Water Act",
  RCRA: "RCRA",
  CERCLA: "CERCLA",
  TSCA: "TSCA",
  EPCRA: "EPCRA",
  AIM: "AIM Act",
  MPRSA: "MPRSA",
  MWTA: "MWTA",
  REFA: "REFA",
  APPS: "APPS",
  MCRBMA: "MCRBMA",
};

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}/g;
const BUSINESS_TOKEN =
  /\b(inc|llc|l\.l\.c|corp|corporation|company|co|ltd|lp|llp|pllc|pc|plc|city|county|town|village|district|authority|university|hospital|school|department|association|partners|state|united states|usa|municipal|water|plant|site|facility|refinery|terminal|pipeline|energy|chemical|services|group|holdings|trust|bank|church|port|airport|railroad|railway|farms?|ranch|mine|mill|works|industries|international|national|america|american)\b/i;

export function outcomeLabel(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : NO_OUTCOME_LABEL;
}

export function statuteLabel(code: string | null | undefined): string {
  if (!code) return "Statute not reported";
  return EPA_STATUTE_LABELS[code] ? `${code} · ${EPA_STATUTE_LABELS[code]}` : code;
}

export function formatShare(part: number, whole: number): string {
  if (!whole) return "—";
  const pct = (part / whole) * 100;
  return `${pct.toFixed(1).replace(/\.0$/, "")}%`;
}

export function formatDays(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return "—";
  const rounded = Math.round(numeric);
  return `${rounded.toLocaleString("en-US")} days`;
}

export function stripContactDetails(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value
    .replace(EMAIL_PATTERN, "")
    .replace(PHONE_PATTERN, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/^[,;\s]+|[,;\s]+$/g, "")
    .trim();
  return cleaned || null;
}

export function looksLikePersonalName(value: string | null | undefined): boolean {
  const cleaned = stripContactDetails(value);
  if (!cleaned) return false;
  if (/\d/.test(cleaned)) return false;
  if (BUSINESS_TOKEN.test(cleaned)) return false;
  if (cleaned.includes("/") || cleaned.includes("&")) return false;
  const tokens = cleaned
    .replace(/,/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length < 2 || tokens.length > 4) return false;
  return tokens.every((token) => /^[A-Za-z][A-Za-z.'-]*$/.test(token));
}

export function redactLeadingPersonalName(value: string | null | undefined): string | null {
  const cleaned = stripContactDetails(value);
  if (!cleaned) return null;
  if (looksLikePersonalName(cleaned)) return INDIVIDUAL_NAME_LABEL;
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length >= 3) {
    const lead = `${tokens[0]} ${tokens[1]}`;
    if (looksLikePersonalName(lead)) {
      return `${INDIVIDUAL_NAME_LABEL} ${tokens.slice(2).join(" ")}`;
    }
  }
  return cleaned;
}

export function redactPublicName(value: string | null | undefined): string | null {
  return redactLeadingPersonalName(value);
}

export function redactCaseTitle(
  caseName: string | null | undefined,
  defendantNames: Array<string | null | undefined> = [],
): string {
  const cleaned = stripContactDetails(caseName) || "Case name not listed";
  let title = redactLeadingPersonalName(cleaned) || cleaned;
  for (const defendant of defendantNames) {
    const raw = stripContactDetails(defendant);
    if (raw && looksLikePersonalName(raw) && title.toLowerCase().includes(raw.toLowerCase())) {
      title = title.replace(new RegExp(escapeRegExp(raw), "ig"), INDIVIDUAL_NAME_LABEL);
    }
  }
  return title;
}

export function echoCaseReportUrl(caseNumber: string | null | undefined): string | null {
  const trimmed = caseNumber?.trim();
  if (!trimmed) return null;
  return `https://echo.epa.gov/enforcement-case-report?id=${encodeURIComponent(trimmed)}`;
}

export function epaCasePath(activityId: string): string {
  return `/epa/cases/${encodeURIComponent(activityId)}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const TIMING_PAIRS = [
  {
    key: "first_to_final_order",
    label: "First stored milestone to Final Order Issued",
  },
  {
    key: "first_to_closed",
    label: "First stored milestone to Enforcement Action Closed",
  },
  {
    key: "complaint_to_final_order",
    label: "Complaint filed or proposed order to Final Order Issued",
  },
  {
    key: "complaint_to_closed",
    label: "Complaint filed or proposed order to Enforcement Action Closed",
  },
  {
    key: "doj_referral_to_entered",
    label: "Referred to DOJ to Final Order Entered",
  },
] as const;
