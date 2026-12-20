const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const US_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const YEAR_PREFIX = /^\d{4}$/;
const YEAR_MONTH_PREFIX = /^\d{4}-\d{2}$/;

export function isBlankSourceDate(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return trimmed === "" || trimmed.toLowerCase() === "nat" || trimmed.toLowerCase() === "none";
}

export function formatSourceDate(value: string | null | undefined): string {
  if (isBlankSourceDate(value)) return "Date unknown";
  const raw = String(value).trim();
  const iso = raw.match(ISO_DATE);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = raw.match(US_DATE);
  if (us) {
    const month = us[1].padStart(2, "0");
    const day = us[2].padStart(2, "0");
    return `${us[3]}-${month}-${day}`;
  }
  return raw.slice(0, 10);
}

export function parseDatePrefix(value: string | null | undefined): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  if (YEAR_PREFIX.test(raw) || YEAR_MONTH_PREFIX.test(raw) || ISO_DATE.test(raw)) {
    return raw.slice(0, 10);
  }
  return undefined;
}

export function datePrefixRange(prefix: string): { start: string; end: string } | null {
  if (YEAR_PREFIX.test(prefix)) {
    const year = Number(prefix);
    return { start: `${prefix}`, end: `${year + 1}` };
  }
  if (YEAR_MONTH_PREFIX.test(prefix)) {
    const [yearText, monthText] = prefix.split("-");
    const year = Number(yearText);
    const month = Number(monthText);
    if (month < 1 || month > 12) return null;
    if (month === 12) return { start: prefix, end: `${year + 1}-01` };
    return { start: prefix, end: `${yearText}-${String(month + 1).padStart(2, "0")}` };
  }
  if (ISO_DATE.test(prefix)) {
    return { start: prefix.slice(0, 10), end: `${prefix.slice(0, 10)}\uffff` };
  }
  return null;
}

export const STATE_NAMES: Record<string, string> = {
  AK: "ALASKA",
  AL: "ALABAMA",
  AR: "ARKANSAS",
  AS: "AMERICAN SAMOA",
  AZ: "ARIZONA",
  CA: "CALIFORNIA",
  CO: "COLORADO",
  CT: "CONNECTICUT",
  DC: "DISTRICT OF COLUMBIA",
  DE: "DELAWARE",
  FL: "FLORIDA",
  GA: "GEORGIA",
  GU: "GUAM",
  HI: "HAWAII",
  IA: "IOWA",
  ID: "IDAHO",
  IL: "ILLINOIS",
  IN: "INDIANA",
  KS: "KANSAS",
  KY: "KENTUCKY",
  LA: "LOUISIANA",
  MA: "MASSACHUSETTS",
  MD: "MARYLAND",
  ME: "MAINE",
  MI: "MICHIGAN",
  MN: "MINNESOTA",
  MO: "MISSOURI",
  MS: "MISSISSIPPI",
  MT: "MONTANA",
  NC: "NORTH CAROLINA",
  ND: "NORTH DAKOTA",
  NE: "NEBRASKA",
  NH: "NEW HAMPSHIRE",
  NJ: "NEW JERSEY",
  NM: "NEW MEXICO",
  NV: "NEVADA",
  NY: "NEW YORK",
  OH: "OHIO",
  OK: "OKLAHOMA",
  OR: "OREGON",
  PA: "PENNSYLVANIA",
  PR: "PUERTO RICO",
  RI: "RHODE ISLAND",
  SC: "SOUTH CAROLINA",
  SD: "SOUTH DAKOTA",
  TN: "TENNESSEE",
  TX: "TEXAS",
  UT: "UTAH",
  VA: "VIRGINIA",
  VI: "VIRGIN ISLANDS",
  VT: "VERMONT",
  WA: "WASHINGTON",
  WI: "WISCONSIN",
  WV: "WEST VIRGINIA",
  WY: "WYOMING",
};

export function stateNameFromCode(code: string | null | undefined): string | undefined {
  if (!code) return undefined;
  return STATE_NAMES[code.trim().toUpperCase()];
}
