import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";

// Search and filter query parameters used by this site. Ordinary paging
// (`page`, `docket_page`) stays crawlable, matching PHMSA Watch.
const FILTER_QUERY_PARAMS = [
  "q",
  "type",
  "agency",
  "state",
  "fatalities",
  "injuries",
  "cost",
  "penalty",
  "multi",
  "active",
  "pair",
  "confidence",
  "view",
  "activity_nr",
  "naics",
  "sic",
  "insp_type",
  "year",
  "registry_id",
  "min_penalty",
  "cas",
  "chemical",
  "parent",
  "parent_slug",
  "case_number",
  "activity_id",
  "region",
  "outcome",
  "statute",
  "docket",
  "status",
  "urgent",
  "tab",
  "docket_q",
  "docket_category",
  "from",
  "to",
] as const;

function filterQueryDisallows(params: readonly string[]): string[] {
  return params.flatMap((param) => [`/*?${param}=`, `/*&${param}=`]);
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", ...filterQueryDisallows(FILTER_QUERY_PARAMS)],
      crawlDelay: 10,
    },
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
