const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE = /\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b/g;
const PERSONAL_TITLE_NAME =
  /\b(?:Mr|Mrs|Ms|Miss|Dr)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g;

// NRC 1481390 must not republish the Olympia street address if a source
// narrative still carries it. City and state stay.
const OLYMPIA_STREET =
  /\b\d{1,6}\s+[A-Z0-9.'-]+(?:\s+[A-Z0-9.'-]+){0,4}\s+(?:ST|STREET|AVE|AVENUE|RD|ROAD|DR|DRIVE|BLVD|WAY|LN|LANE|CT|COURT|PL|PLACE)\b\.?(?:\s*,?\s*OLYMPIA)?/gi;

export function redactNarrative(
  text: string | null | undefined,
  options?: { olympiaNrc?: boolean },
): string | null {
  if (!text) return null;
  let next = text.replace(EMAIL, "[redacted email]").replace(PHONE, "[redacted phone]");
  next = next.replace(PERSONAL_TITLE_NAME, "[redacted name]");
  if (options?.olympiaNrc) {
    next = next.replace(OLYMPIA_STREET, "Olympia");
  }
  return next.replace(/\s+/g, " ").trim();
}
