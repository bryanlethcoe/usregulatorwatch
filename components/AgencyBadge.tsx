import { AGENCY_META, type AgencyCode } from "@/lib/constants";

export function AgencyBadge({ agency }: { agency: AgencyCode | string }) {
  const meta = AGENCY_META[agency as AgencyCode];
  if (!meta) {
    return <span className="pill agency-nrc">{agency}</span>;
  }
  return <span className={`pill ${meta.pillClass}`}>{meta.shortName}</span>;
}
