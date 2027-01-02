/**
 * Builds additive incident-timeline tables from stored keys and high-confidence
 * matches. Does not truncate, reload, delete, or update source agency rows.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool, type PoolClient } from "pg";
import { citedNrcReportNumbers, parsePgTextArray } from "../lib/nrc-updates";
import {
  MATCH_BY_DATE_LOCATION_OPERATOR,
  epaCaseHref,
  matchLabel,
  recordHref,
  type TimelineMatchMethod,
} from "../lib/timeline-links";
import { itemIsOpen, overallTimelineStatus } from "../lib/timeline-status";

type RecordRow = {
  id: string;
  agency: string;
  record_type: string;
  source_id: string;
  title: string;
  company_name: string | null;
  company_slug: string | null;
  facility_name: string | null;
  state: string | null;
  city: string | null;
  event_date: string | null;
  status: string | null;
  summary: string | null;
  reported_cost_usd: string | null;
  penalty_usd: string | null;
  epa_frs_id: string | null;
  metadata: Record<string, unknown>;
};

type Item = {
  key: string;
  date: string | null;
  agency: string;
  itemType: string;
  status: string | null;
  itemOpen: boolean;
  title: string;
  href: string;
  matchMethod: TimelineMatchMethod | "anchor";
  confidence: "key" | "high";
  matchLabel: string;
  reportedCost: string | null;
  penalty: string | null;
  operator: string | null;
  city: string | null;
  state: string | null;
};

type Link = {
  from: string;
  to: string;
  method: TimelineMatchMethod;
  confidence: "key" | "high";
};

const STOP = new Set([
  "inc",
  "llc",
  "lp",
  "co",
  "company",
  "corp",
  "corporation",
  "the",
  "and",
  "of",
  "energy",
  "gas",
  "pipeline",
  "operating",
]);

function tokens(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.length >= 3 && !STOP.has(part));
}

function sharedTokens(a: string | null | undefined, b: string | null | undefined): string[] {
  const right = new Set(tokens(b));
  return tokens(a).filter((token) => right.has(token));
}

function norm(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!us) return null;
  return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}

function daysApart(a: string | null, b: string | null): number | null {
  const leftIso = isoDate(a);
  const rightIso = isoDate(b);
  if (!leftIso || !rightIso) return null;
  const left = Date.parse(`${leftIso}T00:00:00Z`);
  const right = Date.parse(`${rightIso}T00:00:00Z`);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null;
  return Math.abs(Math.round((left - right) / 86_400_000));
}

class UnionFind {
  parent = new Map<string, string>();
  find(id: string): string {
    const current = this.parent.get(id) ?? id;
    if (current !== id) {
      const root = this.find(current);
      this.parent.set(id, root);
      return root;
    }
    this.parent.set(id, id);
    return id;
  }
  union(a: string, b: string) {
    const left = this.find(a);
    const right = this.find(b);
    if (left !== right) this.parent.set(left, right);
  }
}

function closedDate(record: RecordRow): string | null {
  const value = record.metadata?.closed_date;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function recordItem(record: RecordRow, method: Item["matchMethod"], confidence: Item["confidence"]): Item {
  const itemType =
    record.agency === "NRC" && citedNrcReportNumbers(record.summary, record.source_id).length > 0
      ? "nrc_update"
      : record.record_type;
  return {
    key: record.id,
    date: record.event_date,
    agency: record.agency,
    itemType,
    status: record.status,
    itemOpen: itemIsOpen({
      agency: record.agency,
      itemType,
      status: record.status,
      closedDate: closedDate(record),
    }),
    title: record.title,
    href: recordHref(record.id),
    matchMethod: method,
    confidence,
    matchLabel: method === "anchor" ? "Timeline anchor record" : matchLabel(method),
    reportedCost: record.reported_cost_usd,
    penalty: record.penalty_usd,
    operator: record.company_name,
    city: record.city,
    state: record.state,
  };
}

function anchorScore(item: Item): number {
  if (item.agency === "PHMSA" && item.itemType === "incident") return 100;
  if (item.agency === "NRC" && item.itemType === "notification") return 90;
  if (item.agency === "OSHA" && item.itemType === "accident") return 80;
  if (item.agency === "EPA_RMP") return 70;
  if (item.agency === "CSB" && item.itemType === "incident") return 60;
  if (item.agency === "NTSB") return 50;
  if (item.agency === "CSB") return 40;
  if (item.agency === "NRC") return 30;
  return 10;
}

async function main() {
  const urwUrl = process.env.DATABASE_URL;
  const phmsaUrl = process.env.PHMSA_DATABASE_URL;
  if (!urwUrl) throw new Error("DATABASE_URL is required");
  if (!phmsaUrl) throw new Error("PHMSA_DATABASE_URL is required");

  const urw = new Pool({ connectionString: urwUrl, max: 2 });
  const phmsa = new Pool({ connectionString: phmsaUrl, max: 1 });
  const client = await urw.connect();

  try {
    const migration = readFileSync(resolve("migrations/002_incident_timelines.sql"), "utf8");
    await client.query(migration);

    console.error("loading records");
    const records = (
      await client.query<RecordRow>(
        `
        SELECT id, agency, record_type, source_id, title, company_name, company_slug,
               facility_name, state::text AS state, city, event_date::text AS event_date,
               status, summary, reported_cost_usd::text AS reported_cost_usd,
               penalty_usd::text AS penalty_usd, epa_frs_id, metadata
        FROM records
        `,
      )
    ).rows;

    const byId = new Map(records.map((row) => [row.id, row]));
    const nrcBySource = new Map(
      records.filter((row) => row.agency === "NRC").map((row) => [row.source_id, row]),
    );
    const phmsaIncidents = records.filter(
      (row) => row.agency === "PHMSA" && row.record_type === "incident",
    );
    const phmsaBySource = new Map(phmsaIncidents.map((row) => [row.source_id, row]));

    const links: Link[] = [];
    const uf = new UnionFind();
    const coverage = {
      nrc_report_number: { key: 0, loaded: 0 },
      nrc_update_citation: { key: 0, loaded: 0 },
      phmsa_incident_report_number: { key: 0, loaded: 0 },
      osha_inspection_number: { key: 0, matched: 0, injury_rows: 0 },
      high_cross_agency: { kept: 0, skipped_medium: 0 },
      nrc_phmsa_date_location_operator: { kept: 0 },
      ntsb_phmsa_date_location_operator: { kept: 0 },
      csb_phmsa_date_location_operator: { kept: 0 },
      csb_investigation_incident: { kept: 0, ambiguous: 0 },
      epa_icis: { kept: 0, ambiguous: 0, candidate_facilities: 0 },
      bsee_investigation: { linked: 0, reason: "no shared key with operator or INC rows" },
    };

    const addLink = (from: string, to: string, method: TimelineMatchMethod, confidence: "key" | "high") => {
      if (from === to) return;
      links.push({ from, to, method, confidence });
      uf.union(from, to);
    };

    for (const incident of phmsaIncidents) {
      const numbers = parsePgTextArray(String(incident.metadata?.nrc_report_numbers ?? ""));
      for (const number of numbers) {
        coverage.nrc_report_number.key += 1;
        const nrc = nrcBySource.get(number);
        if (!nrc) continue;
        coverage.nrc_report_number.loaded += 1;
        addLink(incident.id, nrc.id, "nrc_report_number", "key");
      }
    }

    for (const nrc of records.filter((row) => row.agency === "NRC")) {
      const cited = citedNrcReportNumbers(nrc.summary, nrc.source_id);
      for (const number of cited) {
        coverage.nrc_update_citation.key += 1;
        const original = nrcBySource.get(number);
        if (!original) continue;
        coverage.nrc_update_citation.loaded += 1;
        addLink(nrc.id, original.id, "nrc_update_citation", "key");
      }
    }

    const enforcementLinks = (
      await phmsa.query<{
        case_or_report_id: string;
        related_incident_reports: Array<{ report_id?: string }> | null;
      }>(
        `
        SELECT case_or_report_id, related_incident_reports
        FROM entries
        WHERE record_type = 'enforcement'
          AND related_incident_reports IS NOT NULL
          AND jsonb_typeof(related_incident_reports) = 'array'
          AND jsonb_array_length(related_incident_reports) > 0
        `,
      )
    ).rows;

    for (const row of enforcementLinks) {
      const caseId = `phmsa-enf-${row.case_or_report_id}`;
      if (!byId.has(caseId)) continue;
      for (const cited of row.related_incident_reports ?? []) {
        const reportId = cited.report_id?.trim();
        if (!reportId) continue;
        coverage.phmsa_incident_report_number.key += 1;
        const incident = phmsaBySource.get(reportId);
        if (!incident) continue;
        coverage.phmsa_incident_report_number.loaded += 1;
        addLink(caseId, incident.id, "phmsa_incident_report_number", "key");
      }
    }

    const existing = (
      await client.query<{
        record_a_id: string;
        record_b_id: string;
        agency_a: string;
        agency_b: string;
        confidence: string;
      }>(`SELECT record_a_id, record_b_id, agency_a, agency_b, confidence FROM cross_agency_links`)
    ).rows;

    for (const row of existing) {
      if (row.confidence !== "high") {
        coverage.high_cross_agency.skipped_medium += 1;
        continue;
      }
      if (!byId.has(row.record_a_id) || !byId.has(row.record_b_id)) continue;
      const pair = [row.agency_a, row.agency_b].sort().join("_");
      if (pair === "NRC_PHMSA") {
        const already = links.some(
          (link) =>
            link.method === "nrc_report_number" &&
            ((link.from === row.record_a_id && link.to === row.record_b_id) ||
              (link.from === row.record_b_id && link.to === row.record_a_id)),
        );
        if (already) continue;
        coverage.nrc_phmsa_date_location_operator.kept += 1;
      }
      if (pair === "NTSB_PHMSA") coverage.ntsb_phmsa_date_location_operator.kept += 1;
      if (pair === "CSB_PHMSA") coverage.csb_phmsa_date_location_operator.kept += 1;
      coverage.high_cross_agency.kept += 1;
      addLink(row.record_a_id, row.record_b_id, "date_location_operator", "high");
    }

    const csbIncidents = records.filter((row) => row.agency === "CSB" && row.record_type === "incident");
    const csbInvestigations = records.filter(
      (row) => row.agency === "CSB" && row.record_type === "investigation",
    );
    for (const investigation of csbInvestigations) {
      const invDate =
        (typeof investigation.metadata?.incident_date === "string"
          ? investigation.metadata.incident_date
          : investigation.event_date) ?? null;
      const candidates = csbIncidents.filter((incident) => {
        if (norm(investigation.state) !== norm(incident.state)) return false;
        if (investigation.city && incident.city && norm(investigation.city) !== norm(incident.city)) {
          return false;
        }
        const gap = daysApart(invDate, incident.event_date);
        if (gap === null || gap > 1) return false;
        return sharedTokens(investigation.company_name, incident.company_name).length > 0;
      });
      if (candidates.length === 1) {
        coverage.csb_investigation_incident.kept += 1;
        addLink(investigation.id, candidates[0].id, "csb_investigation_incident", "high");
      } else if (candidates.length > 1) {
        coverage.csb_investigation_incident.ambiguous += 1;
      }
    }

    const icisFacilities = (
      await client.query<{
        activity_id: string;
        registry_id: string | null;
        facility_name: string | null;
        city: string | null;
        state_code: string | null;
      }>(
        `SELECT activity_id, registry_id, facility_name, city, state_code FROM epa_case_facilities`,
      )
    ).rows;
    const icisCases = (
      await client.query<{
        activity_id: string;
        case_name: string | null;
        activity_status_desc: string | null;
        activity_status_date: string | null;
        total_penalty_assessed_amt: string | null;
      }>(
        `
        SELECT activity_id, case_name, activity_status_desc, activity_status_date,
               total_penalty_assessed_amt::text AS total_penalty_assessed_amt
        FROM epa_case_enforcements
        `,
      )
    ).rows;
    const icisById = new Map(icisCases.map((row) => [row.activity_id, row]));
    const facilitiesByPlace = new Map<string, typeof icisFacilities>();
    for (const facility of icisFacilities) {
      const key = `${norm(facility.state_code)}|${norm(facility.city)}`;
      const list = facilitiesByPlace.get(key) ?? [];
      list.push(facility);
      facilitiesByPlace.set(key, list);
    }

    const rmpRecords = records.filter((row) => row.agency === "EPA_RMP");
    const icisItems = new Map<string, Item>();
    for (const accident of rmpRecords) {
      const place = `${norm(accident.state)}|${norm(accident.city)}`;
      const nearby = facilitiesByPlace.get(place) ?? [];
      const name = accident.facility_name || accident.company_name;
      const facilityHits = nearby.filter(
        (facility) => sharedTokens(name, facility.facility_name).length >= 2,
      );
      const uniqueFacilities = [...new Set(facilityHits.map((row) => row.registry_id || row.facility_name))];
      if (uniqueFacilities.length !== 1) {
        if (facilityHits.length > 1) coverage.epa_icis.ambiguous += 1;
        continue;
      }
      coverage.epa_icis.candidate_facilities += 1;
      const caseIds = [...new Set(facilityHits.map((row) => row.activity_id))];
      const dated = caseIds
        .map((id) => icisById.get(id))
        .filter((row): row is NonNullable<typeof row> => Boolean(row))
        .filter((row) => {
          const caseDate = isoDate(row.activity_status_date);
          const accidentDate = isoDate(accident.event_date);
          const gap = daysApart(accidentDate, caseDate);
          if (gap === null || !accidentDate || !caseDate) return false;
          return caseDate >= accidentDate && gap <= 730;
        });
      if (dated.length === 0) continue;
      if (dated.length > 3) {
        coverage.epa_icis.ambiguous += 1;
        continue;
      }
      for (const icis of dated) {
        const key = `epa-case-${icis.activity_id}`;
        icisItems.set(key, {
          key,
          date: isoDate(icis.activity_status_date),
          agency: "EPA",
          itemType: "enforcement",
          status: icis.activity_status_desc,
          itemOpen: itemIsOpen({
            agency: "EPA",
            itemType: "enforcement",
            status: icis.activity_status_desc,
          }),
          title: icis.case_name || `EPA ICIS case ${icis.activity_id}`,
          href: epaCaseHref(icis.activity_id),
          matchMethod: "date_location_operator",
          confidence: "high",
          matchLabel: MATCH_BY_DATE_LOCATION_OPERATOR,
          reportedCost: null,
          penalty: icis.total_penalty_assessed_amt,
          operator: accident.company_name,
          city: accident.city,
          state: accident.state,
        });
        addLink(accident.id, key, "date_location_operator", "high");
        coverage.epa_icis.kept += 1;
      }
    }

    coverage.osha_inspection_number.injury_rows = Number(
      (
        await client.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM osha_accident_injuries`)
      ).rows[0]?.n ?? 0,
    );
    coverage.osha_inspection_number.key = Number(
      (
        await client.query<{ n: string }>(
          `SELECT COUNT(*)::text AS n FROM osha_accident_injuries WHERE rel_insp_nr IS NOT NULL AND rel_insp_nr <> ''`,
        )
      ).rows[0]?.n ?? 0,
    );
    coverage.osha_inspection_number.matched = Number(
      (
        await client.query<{ n: string }>(
          `
          SELECT COUNT(*)::text AS n
          FROM osha_accident_injuries j
          WHERE j.rel_insp_nr IS NOT NULL AND j.rel_insp_nr <> ''
            AND EXISTS (SELECT 1 FROM osha_inspections i WHERE i.activity_nr = j.rel_insp_nr)
          `,
        )
      ).rows[0]?.n ?? 0,
    );

    const itemsByKey = new Map<string, Item>();
    for (const record of records) {
      itemsByKey.set(record.id, recordItem(record, "anchor", "key"));
    }
    for (const item of icisItems.values()) itemsByKey.set(item.key, item);

    const groups = new Map<string, Set<string>>();
    for (const link of links) {
      const root = uf.find(link.from);
      const set = groups.get(root) ?? new Set<string>();
      set.add(link.from);
      set.add(link.to);
      groups.set(root, set);
    }

    type TimelineDraft = {
      id: string;
      items: Item[];
      links: Link[];
    };
    const drafts: TimelineDraft[] = [];

    for (const members of groups.values()) {
      const items = [...members]
        .map((key) => itemsByKey.get(key))
        .filter((item): item is Item => Boolean(item));
      if (items.length < 2) continue;
      const anchor = [...items].sort((a, b) => anchorScore(b) - anchorScore(a) || a.key.localeCompare(b.key))[0];
      const groupLinks = links.filter((link) => members.has(link.from) && members.has(link.to));
      drafts.push({ id: anchor.key, items, links: groupLinks });
    }

    console.error(`writing ${drafts.length} record timelines`);
    await rebuildTimelineTables(client, drafts);
    console.error("writing OSHA accident timelines");
    await insertOshaTimelines(client);
    await refreshCoverageStats(client, coverage);
    const timelineCount = await client.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM incident_timelines`,
    );
    console.log(
      JSON.stringify(
        { timelines: Number(timelineCount.rows[0]?.n ?? 0), recordLinks: links.length, coverage },
        null,
        2,
      ),
    );
  } finally {
    client.release();
    await urw.end();
    await phmsa.end();
  }
}

async function rebuildTimelineTables(
  client: PoolClient,
  drafts: Array<{ id: string; items: Item[]; links: Link[] }>,
) {
  await client.query("BEGIN");
  try {
    await client.query("DROP TABLE IF EXISTS incident_timeline_links");
    await client.query("DROP TABLE IF EXISTS incident_timeline_members");
    await client.query("DROP TABLE IF EXISTS incident_timeline_items");
    await client.query("DROP TABLE IF EXISTS incident_timelines");
    await client.query("DROP TABLE IF EXISTS incident_timeline_stats");
    const migration = readFileSync(resolve("migrations/002_incident_timelines.sql"), "utf8");
    await client.query(migration);

    const usedIds = new Set<string>();
    const timelineRows: unknown[][] = [];
    const itemRows: unknown[][] = [];
    const memberRows: unknown[][] = [];
    const linkRows: unknown[][] = [];
    const seenMembers = new Set<string>();

    for (const draft of drafts) {
      let id = draft.id;
      if (usedIds.has(id)) id = `${draft.id}-${usedIds.size}`;
      usedIds.add(id);
      const items = [...draft.items]
        .map((item) => {
          const related = draft.links.filter((entry) => entry.from === item.key || entry.to === item.key);
          const preferred =
            item.itemType === "nrc_update"
              ? related.find((entry) => entry.method === "nrc_update_citation") ?? related[0]
              : related.find((entry) => entry.confidence === "key") ?? related[0];
          if (!preferred || item.key === draft.id) return item;
          return {
            ...item,
            matchMethod: preferred.method,
            confidence: preferred.confidence,
            matchLabel: matchLabel(preferred.method),
          };
        })
        .sort((a, b) => {
          const date = (a.date ?? "9999").localeCompare(b.date ?? "9999");
          return date || a.key.localeCompare(b.key);
        });
      const agencies = [...new Set(items.map((item) => item.agency))];
      const dates = items.map((item) => item.date).filter((value): value is string => Boolean(value)).sort();
      const costs = items
        .map((item) => Number(item.reportedCost))
        .filter((value) => Number.isFinite(value) && value > 0);
      const penalties = items
        .map((item) => Number(item.penalty))
        .filter((value) => Number.isFinite(value) && value > 0);
      const operator = items.find((item) => item.operator)?.operator ?? null;
      const city = items.find((item) => item.city)?.city ?? null;
      const state = items.find((item) => item.state)?.state ?? null;
      const title = items.find((item) => item.key === draft.id)?.title ?? items[0].title;
      const search = [
        id,
        title,
        operator,
        city,
        state,
        ...items.flatMap((item) => [item.key, item.title, item.agency, item.itemType, item.status]),
      ]
        .filter(Boolean)
        .join(" ");
      const status = overallTimelineStatus(items.map((item) => ({ itemOpen: item.itemOpen })));
      timelineRows.push([
        id,
        title,
        operator,
        city,
        state,
        dates[0] ?? null,
        dates[dates.length - 1] ?? null,
        status,
        items.length,
        agencies.length,
        agencies,
        costs.length ? costs.reduce((sum, value) => sum + value, 0) : null,
        penalties.length ? penalties.reduce((sum, value) => sum + value, 0) : null,
        search,
        JSON.stringify({ agencies }),
      ]);

      for (const item of items) {
        itemRows.push([
          id,
          item.key,
          item.date,
          item.agency,
          item.itemType,
          item.status,
          item.itemOpen,
          item.title,
          item.href,
          item.matchMethod,
          item.confidence,
          item.matchLabel,
          item.reportedCost,
          item.penalty,
        ]);
        if (!seenMembers.has(item.key)) {
          seenMembers.add(item.key);
          memberRows.push([item.key, id]);
        }
      }

      let linkIndex = 0;
      for (const link of draft.links) {
        linkIndex += 1;
        linkRows.push([
          `${id}:${linkIndex}`,
          id,
          link.from,
          link.to,
          link.method,
          link.confidence,
          matchLabel(link.method),
        ]);
      }
    }

    await insertChunks(
      client,
      `INSERT INTO incident_timelines (
          id, title, operator_name, city, state, start_date, latest_date, overall_status,
          item_count, agency_count, agencies, reported_total_cost_usd, penalty_usd,
          search_text, search_tsv, metadata
        ) VALUES `,
      timelineRows,
      (offset) =>
        `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7},$${offset + 8},$${offset + 9},$${offset + 10},$${offset + 11},$${offset + 12},$${offset + 13},$${offset + 14}, to_tsvector('english', $${offset + 14}), $${offset + 15}::jsonb)`,
    );
    await insertChunks(
      client,
      `INSERT INTO incident_timeline_items (
            timeline_id, item_key, sort_date, agency, item_type, status, item_open, title, href,
            match_method, confidence, match_label, reported_cost_usd, penalty_usd, metadata
          ) VALUES `,
      itemRows,
      (offset) =>
        `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7},$${offset + 8},$${offset + 9},$${offset + 10},$${offset + 11},$${offset + 12},$${offset + 13},$${offset + 14}, '{}'::jsonb)`,
      " ON CONFLICT DO NOTHING",
    );
    await insertChunks(
      client,
      `INSERT INTO incident_timeline_members (member_key, timeline_id) VALUES `,
      memberRows,
      (offset) => `($${offset + 1},$${offset + 2})`,
      " ON CONFLICT (member_key) DO NOTHING",
    );
    await insertChunks(
      client,
      `INSERT INTO incident_timeline_links (
            id, timeline_id, from_key, to_key, link_type, confidence, match_label
          ) VALUES `,
      linkRows,
      (offset) =>
        `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7})`,
      " ON CONFLICT DO NOTHING",
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function insertChunks(
  client: PoolClient,
  prefix: string,
  rows: unknown[][],
  placeholder: (offset: number) => string,
  suffix = "",
  size = 200,
) {
  for (let index = 0; index < rows.length; index += size) {
    const chunk = rows.slice(index, index + size);
    const values: unknown[] = [];
    const tuples = chunk.map((row) => {
      const sql = placeholder(values.length);
      values.push(...row);
      return sql;
    });
    await client.query(`${prefix}${tuples.join(",")}${suffix}`, values);
  }
}

async function insertOshaTimelines(client: PoolClient) {
  await client.query(`
    CREATE TEMP TABLE tmp_osha_accident_insp AS
    SELECT DISTINCT j.summary_nr, j.rel_insp_nr AS activity_nr
    FROM osha_accident_injuries j
    JOIN osha_inspections i ON i.activity_nr = j.rel_insp_nr
    JOIN osha_accidents a ON a.summary_nr = j.summary_nr
    WHERE j.rel_insp_nr IS NOT NULL AND j.rel_insp_nr <> ''
  `);

  await client.query(`
    INSERT INTO incident_timelines (
      id, title, operator_name, city, state, start_date, latest_date, overall_status,
      item_count, agency_count, agencies, reported_total_cost_usd, penalty_usd,
      search_text, search_tsv, metadata
    )
    SELECT
      'osha-accident-' || a.summary_nr,
      COALESCE(NULLIF(a.event_desc, ''), 'OSHA accident ' || a.summary_nr),
      MAX(i.estab_name),
      MAX(i.site_city),
      MAX(i.site_state),
      MIN(LEAST(
        NULLIF(a.event_date::text, '')::date,
        CASE WHEN i.open_date IS NULL OR i.open_date::text ILIKE 'nat' THEN NULL ELSE i.open_date::date END
      )),
      MAX(GREATEST(
        NULLIF(a.event_date::text, '')::date,
        CASE WHEN i.open_date IS NULL OR i.open_date::text ILIKE 'nat' THEN NULL ELSE i.open_date::date END
      )),
      CASE
        WHEN BOOL_OR(i.close_case_date IS NULL OR i.close_case_date::text ILIKE 'nat')
          OR BOOL_OR(v.contest_date IS NOT NULL AND v.final_order_date IS NULL AND COALESCE(v.delete_flag, '') <> 'X')
        THEN 'open'
        ELSE 'closed'
      END,
      1 + COUNT(DISTINCT i.activity_nr) + COUNT(v.citation_id),
      1,
      ARRAY['OSHA']::text[],
      NULL,
      SUM(v.current_penalty),
      CONCAT_WS(' ', 'osha-accident-' || a.summary_nr, a.summary_nr, a.event_desc, MAX(i.estab_name), MAX(i.site_city), MAX(i.site_state), STRING_AGG(DISTINCT i.activity_nr, ' ')),
      to_tsvector('english', CONCAT_WS(' ', a.summary_nr, a.event_desc, MAX(i.estab_name), MAX(i.site_city), MAX(i.site_state))),
      jsonb_build_object('kind', 'osha_accident')
    FROM osha_accidents a
    JOIN tmp_osha_accident_insp m ON m.summary_nr = a.summary_nr
    JOIN osha_inspections i ON i.activity_nr = m.activity_nr
    LEFT JOIN osha_violations v ON v.activity_nr = i.activity_nr
    GROUP BY a.summary_nr, a.event_desc, a.event_date
  `);

  await client.query(`
    INSERT INTO incident_timeline_items (
      timeline_id, item_key, sort_date, agency, item_type, status, item_open, title, href,
      match_method, confidence, match_label, reported_cost_usd, penalty_usd, metadata
    )
    SELECT
      'osha-accident-' || a.summary_nr,
      'osha-accident-' || a.summary_nr,
      CASE WHEN a.event_date IS NULL THEN NULL ELSE a.event_date::date END,
      'OSHA',
      'accident',
      CASE WHEN a.fatality IN ('X', 'Y') THEN 'Fatality reported' ELSE 'Accident investigation' END,
      FALSE,
      COALESCE(NULLIF(a.event_desc, ''), 'OSHA accident ' || a.summary_nr),
      '/osha/accidents/' || a.summary_nr,
      'anchor',
      'key',
      'Timeline anchor record',
      NULL,
      NULL,
      '{}'::jsonb
    FROM osha_accidents a
    WHERE EXISTS (SELECT 1 FROM tmp_osha_accident_insp m WHERE m.summary_nr = a.summary_nr)
  `);

  await client.query(`
    INSERT INTO incident_timeline_items (
      timeline_id, item_key, sort_date, agency, item_type, status, item_open, title, href,
      match_method, confidence, match_label, reported_cost_usd, penalty_usd, metadata
    )
    SELECT DISTINCT ON (m.summary_nr, i.activity_nr)
      'osha-accident-' || m.summary_nr,
      'osha-inspection-' || i.activity_nr,
      CASE WHEN i.open_date IS NULL OR i.open_date::text ILIKE 'nat' THEN NULL ELSE i.open_date::date END,
      'OSHA',
      'inspection',
      CASE WHEN i.close_case_date IS NULL OR i.close_case_date::text ILIKE 'nat' THEN 'Open' ELSE 'Closed' END,
      (i.close_case_date IS NULL OR i.close_case_date::text ILIKE 'nat'),
      'Inspection ' || i.activity_nr || COALESCE(' · ' || NULLIF(i.estab_name, ''), ''),
      '/osha/inspections/' || i.activity_nr,
      'osha_inspection_number',
      'key',
      'OSHA inspection number stored on the accident injury row',
      NULL,
      NULL,
      '{}'::jsonb
    FROM tmp_osha_accident_insp m
    JOIN osha_inspections i ON i.activity_nr = m.activity_nr
  `);

  await client.query(`
    INSERT INTO incident_timeline_items (
      timeline_id, item_key, sort_date, agency, item_type, status, item_open, title, href,
      match_method, confidence, match_label, reported_cost_usd, penalty_usd, metadata
    )
    SELECT
      'osha-accident-' || m.summary_nr,
      'osha-citation-' || v.activity_nr || '-' || COALESCE(v.citation_id, 'na'),
      CASE WHEN v.issuance_date IS NULL OR v.issuance_date::text ILIKE 'nat' THEN NULL ELSE v.issuance_date::date END,
      'OSHA',
      'citation',
      CASE
        WHEN v.delete_flag = 'X' THEN 'Deleted'
        WHEN v.contest_date IS NOT NULL AND v.final_order_date IS NULL THEN 'Contested'
        ELSE 'Issued'
      END,
      (v.contest_date IS NOT NULL AND v.final_order_date IS NULL AND COALESCE(v.delete_flag, '') <> 'X'),
      TRIM(BOTH FROM CONCAT('Citation ', COALESCE(v.citation_id, ''), CASE WHEN v.standard IS NULL OR v.standard = '' THEN '' ELSE ' · ' || v.standard END)),
      '/osha/inspections/' || v.activity_nr,
      'osha_citation_inspection',
      'key',
      'OSHA citation stored on the same inspection',
      NULL,
      v.current_penalty,
      '{}'::jsonb
    FROM tmp_osha_accident_insp m
    JOIN osha_violations v ON v.activity_nr = m.activity_nr
    ON CONFLICT DO NOTHING
  `);

  await client.query(`
    INSERT INTO incident_timeline_members (member_key, timeline_id)
    SELECT item_key, timeline_id
    FROM incident_timeline_items
    WHERE agency = 'OSHA'
    ON CONFLICT DO NOTHING
  `);

  await client.query(`
    INSERT INTO incident_timeline_links (id, timeline_id, from_key, to_key, link_type, confidence, match_label)
    SELECT
      'osha-accident-' || m.summary_nr || ':insp:' || m.activity_nr,
      'osha-accident-' || m.summary_nr,
      'osha-accident-' || m.summary_nr,
      'osha-inspection-' || m.activity_nr,
      'osha_inspection_number',
      'key',
      'OSHA inspection number stored on the accident injury row'
    FROM tmp_osha_accident_insp m
    ON CONFLICT DO NOTHING
  `);

  await client.query(`
    INSERT INTO incident_timeline_links (id, timeline_id, from_key, to_key, link_type, confidence, match_label)
    SELECT
      'osha-accident-' || m.summary_nr || ':cit:' || v.activity_nr || '-' || COALESCE(v.citation_id, 'na'),
      'osha-accident-' || m.summary_nr,
      'osha-inspection-' || v.activity_nr,
      'osha-citation-' || v.activity_nr || '-' || COALESCE(v.citation_id, 'na'),
      'osha_citation_inspection',
      'key',
      'OSHA citation stored on the same inspection'
    FROM tmp_osha_accident_insp m
    JOIN osha_violations v ON v.activity_nr = m.activity_nr
    ON CONFLICT DO NOTHING
  `);
}

async function refreshCoverageStats(client: PoolClient, coverage: Record<string, unknown>) {
  const linkCounts = await client.query(
    `SELECT link_type, confidence, COUNT(*)::int AS n FROM incident_timeline_links GROUP BY 1, 2 ORDER BY 1, 2`,
  );
  const timelineCounts = await client.query(
    `
    SELECT COUNT(*)::int AS timelines,
           COUNT(*) FILTER (WHERE overall_status = 'open')::int AS open_timelines,
           COUNT(*) FILTER (WHERE overall_status = 'closed')::int AS closed_timelines
    FROM incident_timelines
    `,
  );
  await client.query(`DELETE FROM incident_timeline_stats WHERE key = 'coverage'`);
  await client.query(
    `
    INSERT INTO incident_timeline_stats (key, payload, updated_at)
    VALUES ('coverage', $1::jsonb, NOW())
    `,
    [
      JSON.stringify({
        ...coverage,
        link_counts: linkCounts.rows,
        timeline_counts: timelineCounts.rows[0],
      }),
    ],
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

