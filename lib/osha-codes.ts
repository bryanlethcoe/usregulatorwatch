export const OSHA_INSPECTION_TYPES: Record<string, string> = {
  A: "Accident",
  B: "Complaint",
  C: "Referral",
  D: "Monitoring",
  E: "Variance",
  F: "Follow-up",
  G: "Unprogrammed related",
  H: "Planned",
  I: "Programmed planned",
  J: "Unprogrammed other",
  K: "Programmed related",
  L: "Programmed other",
  M: "Fatality or catastrophe",
};

export const OSHA_INSPECTION_SCOPES: Record<string, string> = {
  A: "Complete",
  B: "Partial",
  C: "Records only",
  D: "No inspection",
};

export const OSHA_VIOLATION_TYPES: Record<string, string> = {
  S: "Serious",
  W: "Willful",
  R: "Repeat",
  O: "Other",
  U: "Unclassified",
};

export const OSHA_SAFETY_HEALTH: Record<string, string> = {
  S: "Safety",
  H: "Health",
};

export function labelFromMap(
  map: Record<string, string>,
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const key = value.trim().toUpperCase();
  return map[key] ? `${map[key]} (${key})` : value;
}
