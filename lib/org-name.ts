const LEGAL_SUFFIXES = new Set([
  "incorporated",
  "inc",
  "llc",
  "corp",
  "corporation",
  "company",
  "co",
  "ltd",
  "limited",
  "lp",
  "llp",
  "plc",
  "pllc",
  "pc",
  "pa",
  "na",
]);

export function normalizeOrgName(value: string | null | undefined): string | null {
  if (!value) return null;
  let text = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  text = text.replace(/\bu s a\b/g, "usa").replace(/\bu s\b/g, "us");
  const parts = text.split(" ").filter(Boolean);
  while (parts.length > 1 && LEGAL_SUFFIXES.has(parts[parts.length - 1] ?? "")) {
    parts.pop();
  }
  if (parts[0] === "the" && parts.length > 1) parts.shift();
  const normalized = parts.join(" ").trim();
  return normalized || null;
}

export function normalizePlace(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text || null;
}

export function normalizeState(value: string | null | undefined): string | null {
  const text = value?.trim().toUpperCase();
  if (!text) return null;
  return /^[A-Z]{2}$/.test(text) ? text : null;
}

export function oshaMatchLabel(): string {
  return "Name/address match";
}

export function isHighConfidenceOshaMatch(input: {
  companyName: string | null | undefined;
  oshaName: string | null | undefined;
  companyCity: string | null | undefined;
  oshaCity: string | null | undefined;
  companyState: string | null | undefined;
  oshaState: string | null | undefined;
}): boolean {
  const companyName = normalizeOrgName(input.companyName);
  const oshaName = normalizeOrgName(input.oshaName);
  const companyCity = normalizePlace(input.companyCity);
  const oshaCity = normalizePlace(input.oshaCity);
  const companyState = normalizeState(input.companyState);
  const oshaState = normalizeState(input.oshaState);
  return Boolean(
    companyName &&
      oshaName &&
      companyName === oshaName &&
      companyCity &&
      oshaCity &&
      companyCity === oshaCity &&
      companyState &&
      oshaState &&
      companyState === oshaState,
  );
}
