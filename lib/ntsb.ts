export const NTSB_DOCKET_ORIGIN = "https://web.ntsb.gov/Docket/";

export function ntsbDocketPageUrl(ntsbNumber: string): string {
  return `${NTSB_DOCKET_ORIGIN}?NTSBNumber=${encodeURIComponent(ntsbNumber)}`;
}

export function rewriteNtsbDocketUrl(
  url: string | null | undefined,
  fallbackNumber?: string | null,
): string | null {
  const raw = url?.trim();
  if (!raw) {
    return fallbackNumber ? ntsbDocketPageUrl(fallbackNumber) : null;
  }
  return raw.replace(
    /^https?:\/\/data\.ntsb\.gov\/Docket\/?/i,
    NTSB_DOCKET_ORIGIN,
  );
}

export function docketItemHref(item: {
  file_link?: string | null;
  viewer_link?: string | null;
  link_is_fallback?: boolean | null;
  docket_url?: string | null;
  ntsb_number: string;
}): string {
  const fileLink = item.file_link?.trim();
  if (fileLink && !item.link_is_fallback) return fileLink;
  const viewer = item.viewer_link?.trim();
  if (viewer) {
    return rewriteNtsbDocketUrl(viewer, item.ntsb_number) ?? viewer;
  }
  return (
    rewriteNtsbDocketUrl(item.docket_url, item.ntsb_number) ??
    ntsbDocketPageUrl(item.ntsb_number)
  );
}

export function ntsbNumberFromRecord(record: {
  source_id: string;
  metadata?: Record<string, unknown> | null;
}): string {
  const fromMeta = record.metadata?.ntsb_number;
  if (typeof fromMeta === "string" && fromMeta.trim()) return fromMeta.trim();
  return record.source_id;
}
