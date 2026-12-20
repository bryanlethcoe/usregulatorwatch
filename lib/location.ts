import type { RecordRow } from "@/lib/types";

function metaString(metadata: Record<string, unknown>, key: string): string | null {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function formatLocation(record: Pick<RecordRow, "agency" | "city" | "state" | "county" | "metadata">): string {
  if (record.agency === "BSEE") {
    const region = metaString(record.metadata, "region_name");
    const area = metaString(record.metadata, "area_block");
    if (region && region !== "Y") {
      return area ? `${area} · ${region} (federal OCS)` : `${region} (federal OCS)`;
    }
    if (area) return `${area} · federal OCS waters`;
    return "Federal OCS waters";
  }

  const cityState = [record.city, record.state].filter(Boolean).join(", ");
  if (cityState) return cityState;
  if (record.county && record.state) return `${record.county}, ${record.state}`;
  if (record.state) return record.state;
  if (record.county) return record.county;
  return "Location not reported";
}

export function companyOrFacility(record: Pick<RecordRow, "company_name" | "facility_name">): string {
  return record.company_name || record.facility_name || "Operator not named";
}
