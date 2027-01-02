const CITED_NRC_PATTERNS = [
  /ORIGINAL REPORT(?: NUMBER)?\s*#?\s*(\d{6,8})/gi,
  /(?:UPDATE|CORRECTION)\s+(?:TO|FOR)\s+(?:A\s+)?(?:NRC\s+)?(?:ORIGINAL\s+)?REPORT(?:\s+NUMBER)?\s*#?\s*(\d{6,8})/gi,
  /(?:PHMSA\s+)?(?:REQUIRED\s+)?UPDATE\s+(?:TO|FOR)\s+(?:NRC\s+)?REPORT(?:\s+NUMBER)?\s*#?\s*(\d{6,8})/gi,
  /NRC(?:\s+ORIGINAL)?\s+REPORT(?:\s+NUMBER)?\s*#?\s*(\d{6,8})/gi,
  /REPORT\s*#\s*(\d{6,8})/gi,
];

export function citedNrcReportNumbers(
  summary: string | null | undefined,
  selfSourceId?: string | null,
): string[] {
  if (!summary) return [];
  const found = new Set<string>();
  for (const pattern of CITED_NRC_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of summary.matchAll(pattern)) {
      const value = match[1];
      if (!value) continue;
      if (selfSourceId && value === selfSourceId) continue;
      found.add(value);
    }
  }
  return [...found];
}

export function parsePgTextArray(value: string | null | undefined): string[] {
  if (!value) return [];
  const trimmed = value.trim();
  if (!trimmed || trimmed === "{}" || trimmed === "[]" || trimmed === "null") return [];
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return trimmed
      .slice(1, -1)
      .split(",")
      .map((part) => part.replace(/^"+|"+$/g, "").trim())
      .filter(Boolean);
  }
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return trimmed
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter((part) => /^\d{6,8}$/.test(part));
}
