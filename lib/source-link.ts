export function sourceLinkLabel(record: {
  agency: string;
  record_type: string;
  id: string;
  source_url?: string | null;
}): string {
  if (
    record.agency === "BSEE" &&
    (record.record_type === "enforcement" || record.id.startsWith("bsee-inc-"))
  ) {
    return "BSEE INCs query portal (filter by operator & date)";
  }
  if (record.agency === "BSEE" && record.id.startsWith("bsee-inv-")) {
    return "BSEE Raw Data portal";
  }
  if (record.agency === "NRC") {
    return "USCG NRC FOIA data portal";
  }
  if (
    record.agency === "EPA_RMP" &&
    record.source_url?.includes("echo.epa.gov/detailed-facility-report")
  ) {
    return "EPA ECHO Detailed Facility Report";
  }
  return "Official source";
}
