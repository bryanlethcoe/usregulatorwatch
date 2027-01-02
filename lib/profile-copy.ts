export function relatedFacilitiesLabel(): string {
  return "Related facilities";
}

export function operatorsSharingProgramsLabel(parentName?: string | null): string {
  if (parentName) {
    return `Operators sharing programs reported under ${parentName}`;
  }
  return "Operators sharing programs";
}

export function reportedTotalCostLabel(): string {
  return "Reported total cost";
}

export function epaIcisExplorerHref(activityId: string): string {
  return `/epa?view=cases&activity_id=${encodeURIComponent(activityId)}`;
}

export function epaTriExplorerHref(registryId: string): string {
  return `/epa?view=tri&registry_id=${encodeURIComponent(registryId)}`;
}

// TODO: link OSHA citation outcomes after /osha/outcomes is on main.
// TODO: link EPA case pages after /epa/cases/[id], /epa/outcomes, and /epa/doj-cases are on main.
export const PENDING_OUTCOME_PAGE_TODOS = [
  "/osha/outcomes",
  "/epa/outcomes",
  "/epa/doj-cases",
  "/epa/cases/[id]",
] as const;
