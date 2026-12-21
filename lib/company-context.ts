export type CompanyContextNote = {
  matches: (slug: string) => boolean;
  text: string;
  href: string;
  linkLabel: string;
};

export const COMPANY_CONTEXT_NOTES: CompanyContextNote[] = [
  {
    matches: (slug) => slug === "taylor-energy" || slug.startsWith("taylor-energy-"),
    text: "Taylor Energy's high volume of NRC notifications reflects ongoing sheen reports from the MC-20 Gulf of Mexico platform toppled during Hurricane Ivan (2004).",
    href: "https://www.doi.gov/restoration/settlement-reached-taylor-energy-oil-spill-largest-oil-spill-you-never-heard",
    linkLabel: "DOI: Taylor Energy MC-20 Oil Spill Settlement",
  },
];

export function getCompanyContextNote(slug: string): CompanyContextNote | null {
  return COMPANY_CONTEXT_NOTES.find((note) => note.matches(slug)) ?? null;
}
