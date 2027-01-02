export type TimelineOverallStatus = "open" | "closed";

const CLOSED_STATUS =
  /^(closed|complete|completed|concluded|closed superseded|compliance achieved|supplemental final|original final)$/i;

export function itemIsOpen(input: {
  agency: string;
  itemType: string;
  status?: string | null;
  closedDate?: string | null;
}): boolean {
  const status = input.status?.trim() ?? "";
  const closedDate = input.closedDate?.trim() ?? "";

  // A closed item closes only itself. Notifications and incident filings do
  // not keep a timeline open after they are recorded.
  if (input.itemType === "notification" || input.itemType === "nrc_update") {
    return false;
  }
  if (input.itemType === "incident" || input.itemType === "accident") {
    return false;
  }

  if (input.agency === "PHMSA" && input.itemType === "enforcement") {
    if (closedDate) return false;
    return !/^closed$/i.test(status);
  }

  if (input.agency === "OSHA" && input.itemType === "inspection") {
    return !closedDate;
  }

  if (input.agency === "OSHA" && input.itemType === "citation") {
    if (/deleted/i.test(status)) return false;
    return /contest/i.test(status);
  }

  if (input.agency === "EPA" && input.itemType === "enforcement") {
    return !CLOSED_STATUS.test(status) && !/final order/i.test(status);
  }

  if (input.agency === "CSB" && input.itemType === "investigation") {
    return /ongoing|current|open/i.test(status) || status === "";
  }

  if (input.agency === "NTSB") {
    return /^open$/i.test(status);
  }

  if (closedDate) return false;
  if (!status) return false;
  return !CLOSED_STATUS.test(status);
}

export function overallTimelineStatus(
  items: Array<{ itemOpen: boolean }>,
): TimelineOverallStatus {
  return items.some((item) => item.itemOpen) ? "open" : "closed";
}

export function overallStatusLabel(status: TimelineOverallStatus): string {
  return status === "open" ? "Open" : "Closed";
}

export function overallStatusNote(status: TimelineOverallStatus): string {
  if (status === "open") {
    return "A closed item closes only itself. This timeline stays open while any linked case, inspection, or investigation is still open.";
  }
  return "Every linked case, inspection, and investigation on this timeline is closed.";
}
