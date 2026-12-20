# US Regulator Watch

Phase 1 public-data site for [usregulatorwatch.com](https://usregulatorwatch.com).

The Next.js App Router application reads the live Neon Postgres tables `agencies`, `records`, `facilities`, `cross_agency_links`, `company_profiles`, and `site_stats`. Homepage KPIs, agency counts, and unfiltered trends use precomputed `site_stats` rows.

Follow-up routes include `/recommendations`, `/rss.xml`, `/submit`, `/sponsor`, and `/newsletter`. PHMSA agency pills and filing links go to [phmsawatch.com](https://phmsawatch.com). NTSB record pages read `ntsb_docket_items` when that table is present and otherwise show the investigation docket page. Tip, correction, and sponsor notes are stored in `public_submissions` after `migrations/001_public_submissions.sql` is applied. Newsletter signup stays disabled until a mailing list is configured.

## Local development

```bash
cp .env.example .env.local
# set DATABASE_URL to the pooled Neon connection string
npm install
npm run dev
```

`npm run build` succeeds even when `DATABASE_URL` is absent. Live pages skip database queries in that case.

## Scripts

- `npm test` — unit tests for money formatting, cost/penalty separation, pagination, and filters
- `npx tsc --noEmit` — TypeScript check
- `npm run lint` — ESLint
- `npm run build` — production build
