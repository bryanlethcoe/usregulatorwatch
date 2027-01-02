# US Regulator Watch

Public-data site for [usregulatorwatch.com](https://usregulatorwatch.com).

The Next.js App Router application reads the live Neon Postgres tables `agencies`, `records`, `facilities`, `cross_agency_links`, `company_profiles`, and `site_stats`. Homepage KPIs, agency counts, and unfiltered trends use precomputed `site_stats` rows.

Phase 2 adds `/parents`, `/osha`, and `/epa` explorers over the loaded OSHA, EPA bulk, and TRI parent-crosswalk tables. Those pages use indexed filters, static handoff counts, and `LIMIT N+1` pagination so multi-million-row tables are never counted or scanned with leading-wildcard searches. `/osha/outcomes` reads the additive `osha_citation_outcome_stats` summary table rather than aggregating the 13 million citation rows on each request. `/epa/outcomes` and `/epa/doj-cases` read additive summary tables rather than aggregating the ICIS case files on each request.

Company and parent profiles read additive `company_cross_agency_rollups` and `parent_cross_agency_rollups` tables, plus high-confidence OSHA name/address matches and EPA FRS, ICIS, and TRI links. Apply `migrations/002_cross_agency_profiles.sql` and `scripts/populate-cross-agency-profiles.sql` to refresh those tables. Source OSHA, EPA, and Stage 1 rows are not rewritten.

`/timelines` lists incident-to-enforcement timelines built from stored keys and high-confidence matches. Apply `migrations/002_incident_timelines.sql` and run `npx tsx scripts/build-incident-timelines.ts` with `DATABASE_URL` and `PHMSA_DATABASE_URL` to rebuild the additive timeline tables. Source agency rows are not truncated, reloaded, deleted, or updated.

Follow-up routes include `/recommendations`, `/rss.xml`, `/submit`, `/sponsor`, and `/newsletter`. PHMSA agency pills and filing links go to [phmsawatch.com](https://phmsawatch.com). The header and footer FERC links go to [fercwatch.com](https://fercwatch.com); this desk does not load FERC records. NTSB record pages read `ntsb_docket_items` when that table is present and otherwise show the investigation docket page. Tip, correction, and sponsor notes are stored in `public_submissions` after `migrations/001_public_submissions.sql` is applied. Newsletter signup stays disabled until a mailing list is configured.

## Local development

```bash
cp .env.example .env.local
# set DATABASE_URL to the pooled Neon connection string
npm install
npm run dev
```

`npm run build` succeeds even when `DATABASE_URL` is absent. Live pages skip database queries in that case.

## Scripts

- `npm test` — unit tests for money formatting, cost/penalty separation, pagination, filters, Phase 2 helpers, OSHA citation outcomes, and EPA case outcomes
- `npx tsc --noEmit` — TypeScript check
- `npm run lint` — ESLint
- `npm run build` — production build
