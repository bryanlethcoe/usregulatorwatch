import type { NextConfig } from "next";

const CACHE_HEADER = "public, s-maxage=3600, stale-while-revalidate=86400";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["pg"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/timelines/:id",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/osha/accidents/:summary_nr",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/records/:id",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/companies/:slug",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/parents/:slug",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/osha/inspections/:activity_nr",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/osha/outcomes",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/epa/facilities/:registry_id",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/epa/cases/:activity_id",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/epa/outcomes",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/epa/doj-cases",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/agencies/:code",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/trends",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/source-data",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/recommendations",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
      {
        source: "/rss.xml",
        headers: [{ key: "Cache-Control", value: CACHE_HEADER }],
      },
    ];
  },
};

export default nextConfig;
