import { cacheLife } from "next/cache";
import { RSS_ITEM_LIMIT, SITE_NAME, SITE_URL } from "@/lib/constants";
import { hasDatabaseUrl, query } from "@/lib/db";
import { escapeXml } from "@/lib/xml";
import type { RecordRow } from "@/lib/types";

async function loadRecentVerifiedRecords(): Promise<RecordRow[]> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  if (!hasDatabaseUrl()) return [];
  return query<RecordRow>(
    `
    SELECT
      r.id,
      r.agency,
      r.record_type,
      r.source_id,
      r.title,
      r.company_name,
      r.company_slug,
      r.facility_name,
      r.epa_frs_id,
      r.state,
      r.city,
      r.county,
      r.event_date::text AS event_date,
      r.fatalities,
      r.injuries,
      r.reported_cost_usd::text AS reported_cost_usd,
      r.penalty_usd::text AS penalty_usd,
      r.status,
      left(r.summary, 320) AS summary,
      r.source_url,
      r.pdf_url,
      r.phmsawatch_url,
      r.metadata
    FROM records r
    WHERE r.agency <> 'NRC'
    ORDER BY r.event_date DESC NULLS LAST, r.id
    LIMIT $1
    `,
    [RSS_ITEM_LIMIT],
  );
}

function rfc822Date(value: string | null): string {
  if (!value) return new Date().toUTCString();
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return new Date().toUTCString();
  return parsed.toUTCString();
}

export async function buildRssXml(): Promise<string> {
  const records = await loadRecentVerifiedRecords();
  const items = records
    .map((record) => {
      const link = `${SITE_URL}/records/${encodeURIComponent(record.id)}`;
      const description = record.summary?.trim() || record.title;
      return `    <item>
      <title>${escapeXml(record.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${rfc822Date(record.event_date)}</pubDate>
      <category>${escapeXml(record.agency)}</category>
      <description>${escapeXml(description)}</description>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${escapeXml(SITE_URL)}</link>
    <description>Recent verified CSB, EPA RMP, BSEE, NTSB, and PHMSA records. NRC unverified initial notifications are omitted from this feed.</description>
    <language>en-us</language>
${items}
  </channel>
</rss>
`;
}
