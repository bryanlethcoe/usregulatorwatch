# US Regulator Watch

Phase 1 public-data site for [usregulatorwatch.com](https://usregulatorwatch.com).

The Next.js App Router application reads the live Neon Postgres tables `agencies`, `records`, `facilities`, `cross_agency_links`, `company_profiles`, and `site_stats`. Homepage KPIs, agency counts, and unfiltered trends use precomputed `site_stats` rows.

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
