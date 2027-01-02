export const MATCH_BY_DATE_LOCATION_OPERATOR =
  "matched by date, location, and operator";

export type TimelineMatchMethod =
  | "nrc_report_number"
  | "nrc_update_citation"
  | "phmsa_incident_report_number"
  | "osha_inspection_number"
  | "osha_citation_inspection"
  | "csb_investigation_incident"
  | "date_location_operator";

export function matchLabel(method: TimelineMatchMethod): string {
  switch (method) {
    case "nrc_report_number":
      return "NRC report number stored on the PHMSA filing";
    case "nrc_update_citation":
      return "NRC update cites the original report number";
    case "phmsa_incident_report_number":
      return "PHMSA incident Report_Number stored on the enforcement case";
    case "osha_inspection_number":
      return "OSHA inspection number stored on the accident injury row";
    case "osha_citation_inspection":
      return "OSHA citation stored on the same inspection";
    case "csb_investigation_incident":
      return MATCH_BY_DATE_LOCATION_OPERATOR;
    case "date_location_operator":
      return MATCH_BY_DATE_LOCATION_OPERATOR;
  }
}

export function isHighConfidence(confidence: string): boolean {
  return confidence === "high" || confidence === "key";
}

export function timelineHref(id: string): string {
  return `/timelines/${encodeURIComponent(id)}`;
}

export function recordHref(recordId: string): string {
  return `/records/${encodeURIComponent(recordId)}`;
}

export function oshaAccidentHref(summaryNr: string): string {
  return `/osha/accidents/${encodeURIComponent(summaryNr)}`;
}

export function oshaInspectionHref(activityNr: string): string {
  return `/osha/inspections/${encodeURIComponent(activityNr)}`;
}

export function epaCaseHref(activityId: string): string {
  return `/epa?view=cases&activity_id=${encodeURIComponent(activityId)}`;
}
