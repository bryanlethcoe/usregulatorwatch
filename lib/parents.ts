export type ParentConfidence = "high" | "medium" | "low";

export function slugifyParentName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function latestTriParentLabel(year: number | string | null | undefined): string {
  const parsed = typeof year === "number" ? year : Number.parseInt(String(year ?? ""), 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return `Latest EPA TRI reported parent (${parsed})`;
  }
  return "Latest EPA TRI reported parent";
}

export function parentRollupBadgeLabel(parentName: string): string {
  return `EPA TRI parent rollup: ${parentName}`;
}

export function isHighOrMediumConfidence(
  confidence: string | null | undefined,
): confidence is "high" | "medium" {
  return confidence === "high" || confidence === "medium";
}

export function shouldShowParentBadge(input: {
  entityType: "record" | "company_profile" | "facility";
  agency?: string | null;
  confidence?: string | null;
}): boolean {
  if (isHighOrMediumConfidence(input.confidence)) return true;
  // CSB investigations currently match only by company-name alias. Some unambiguous
  // CSB rows, including the Dow Louisiana Operations investigation, are stored as low.
  return (
    input.entityType === "record" &&
    input.agency === "CSB" &&
    input.confidence === "low"
  );
}

export function parseParentSlug(value: string | null | undefined): string | undefined {
  const raw = value?.trim().toLowerCase();
  if (!raw) return undefined;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw)) return undefined;
  return raw.slice(0, 80);
}
