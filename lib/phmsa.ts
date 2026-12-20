export const PHMSA_WATCH_HOME = "https://phmsawatch.com";
export const PHMSA_WATCH_BULLETINS = "https://phmsawatch.com/advisory-bulletins";

export function phmsaWatchRecordUrl(record: {
  agency: string;
  source_id: string;
  phmsawatch_url?: string | null;
}): string | null {
  if (record.agency !== "PHMSA") return null;
  const stored = record.phmsawatch_url?.trim();
  if (stored) return stored;
  return `${PHMSA_WATCH_HOME}/records/${encodeURIComponent(record.source_id)}`;
}

export function isPhmsaAgency(agency: string): boolean {
  return agency === "PHMSA";
}
