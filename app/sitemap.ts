import type { MetadataRoute } from "next";
import { AGENCY_META, SITE_URL } from "@/lib/constants";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const core = ["", "/linked", "/companies", "/trends", "/source-data"].map((path) => ({
    url: `${SITE_URL}${path || "/"}`,
    lastModified: now,
    changeFrequency: "daily" as const,
    priority: path === "" ? 1 : 0.7,
  }));
  const agencies = Object.values(AGENCY_META).map((agency) => ({
    url: `${SITE_URL}${agency.href}`,
    lastModified: now,
    changeFrequency: "daily" as const,
    priority: 0.6,
  }));
  return [...core, ...agencies];
}
