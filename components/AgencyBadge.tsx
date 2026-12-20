import { AGENCY_META, type AgencyCode } from "@/lib/constants";
import { PHMSA_WATCH_HOME } from "@/lib/phmsa";

export function AgencyBadge({ agency }: { agency: AgencyCode | string }) {
  const meta = AGENCY_META[agency as AgencyCode];
  if (!meta) {
    return <span className="pill agency-nrc">{agency}</span>;
  }
  if (agency === "PHMSA") {
    return (
      <a
        className={`pill ${meta.pillClass}`}
        href={PHMSA_WATCH_HOME}
        rel="noreferrer"
        title="Open PHMSA Watch"
      >
        {meta.shortName}
      </a>
    );
  }
  return <span className={`pill ${meta.pillClass}`}>{meta.shortName}</span>;
}
