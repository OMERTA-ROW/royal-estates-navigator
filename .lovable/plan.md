# PROPOSAL ONLY: owner-managed county expansion (no changes made)

Nothing in this plan has been applied. No code, migrations, data, discovery, imports or publishing.

## Findings in the current code (checked this turn)
- `getCountyRules()` in `src/lib/county-rules.ts` returns DeKalb rules for **any** county, known or not. So unknown counties are not reliably rejected today. That must be fixed before expansion.
- The importer (`src/lib/dekalb-importers.server.ts`, about line 632) loads existing parcels filtered **by owner only** and matches on `normalized_parcel_id`. It does not filter by county, and every insert hard-codes `county: "DeKalb County, GA"`. Matching is effectively scoped to DeKalb only because DeKalb is the only county.
- Seven migrations exist (0000–0006). The next one would be 0007, applied through the managed migration tool.
- DeKalb coverage stays **unverified**. Reaching a GIS URL or passing fixture tests does not count as coverage proof.

## Goals
1. Unknown counties are rejected everywhere: rules, evidence, criteria, importer, autopilot.
2. Importer matching uses owner + normalized county + normalized parcel ID.
3. Owner-only county settings, with an audit trail, built only with the supported migration tool.
4. Atomic, retry-safe import provenance, proven on isolated staging fixtures before a second county can be enabled.
5. Discovery stays disabled. Results stay private for owner review.

## Schema (migration 0007, applied with the managed migration tool only)
Order inside the migration: create tables, then GRANTs, then enable RLS, then policies. Helper functions come before any policy that uses them. Only additive changes: no drops, renames or type changes.

1. `public.owner_county_settings`
   - `user_id uuid`, `county_key text`, `enabled boolean default false`, `coverage_status text default 'unverified'` (allowed values: unverified / staging_validated / verified), `discovery_enabled boolean default false`, `updated_at timestamptz`
   - Primary key: (user_id, county_key)
   - A validation trigger rejects any `county_key` not in a server-maintained allowlist table `public.county_registry` (read-only for users).
   - The same trigger blocks `discovery_enabled = true` and `coverage_status = 'verified'` from client writes. Only a SECURITY DEFINER function, after it checks for a passing validation run, may raise coverage to `staging_validated`. `verified` stays unreachable in this phase.
   - A trigger blocks `enabled = true` for a second county until DeKalb has a `staging_validated` run on record.
2. `public.county_registry`: `county_key` PK, `label`, `state`, `active boolean`. Seeded with `dekalb_ga` only. Users can SELECT it. No user role can write to it.
3. `public.county_settings_audit` (append-only)
   - `id`, `user_id`, `county_key`, `action`, `old_value jsonb`, `new_value jsonb`, `actor uuid`, `created_at`
   - Filled by an AFTER trigger on `owner_county_settings`. Users can only SELECT their own rows. No UPDATE or DELETE grants.
4. `public.import_batches`
   - `id`, `user_id`, `county_key`, `source_key`, `idempotency_key text`, `payload_hash text`, `status` (pending / committed / failed), `environment` (staging / live), `started_at`, `finished_at`
   - Unique constraint on (user_id, county_key, idempotency_key)
5. `public.parcel_source_observations` (append-only)
   - `id`, `batch_id`, `user_id`, `county_key`, `normalized_parcel_id`, `property_id`, `source_url`, `retrieved_at`, `observation_hash`, `raw jsonb`
   - Unique constraint on (user_id, county_key, normalized_parcel_id, observation_hash), so an identical retry does nothing and a changed observation adds a new row.
6. `properties`: add a nullable `county_key` column, backfill it to `dekalb_ga` where the county matches DeKalb, then add a unique index on (user_id, county_key, normalized_parcel_id). Before adding the index, check for duplicates. If any exist, add the index NOT VALID and send those parcels to owner review.
7. `public.import_parcel_review` (owner-only): ambiguous matches with a reason. Never promoted automatically.
8. A SECURITY DEFINER function `public.apply_parcel_import(batch jsonb)`
   - Runs as one transaction: claims the batch by idempotency key, upserts the parcel by (owner, county, parcel), inserts the observation, sends ambiguous rows to review, and marks the batch committed.
   - Must preserve: existing property IDs, documents, owner-entered prices and county evidence.
   - Rejects unknown or disabled counties and a caller who is not the owner (`auth.uid()` check).

Grants: `authenticated` gets SELECT on all new tables, INSERT/UPDATE only on `owner_county_settings`, and EXECUTE on the function. `service_role` gets ALL. `anon` gets nothing. Every policy checks `user_id = auth.uid()`. The registry has a SELECT-only policy.

## Files affected
- `src/lib/county-rules.ts`: `getCountyRules` returns null or throws for unknown counties, with no DeKalb fallback. Add `resolveCountyKey()`.
- `src/lib/dekalb-importers.server.ts`: build batches with idempotency keys and payload hashes, call `apply_parcel_import`, remove the hard-coded county, and match by county key.
- `src/lib/prime-promotion.ts` / `.functions.ts`: reject unknown counties in criteria and evidence, and require the county to be enabled in owner settings.
- `src/lib/autopilot-engine.server.ts`: only enabled, registered counties. Discovery stays off.
- New `src/lib/county-settings.functions.ts` and `.server.ts`: get and update owner settings, and read the audit log.
- `src/components/PrimePromotionControls.tsx` (or a small new settings panel): county list with Enabled / Coverage: Unverified labels. No discovery toggle in the interface.
- `src/routes/api/public/daily-county-refresh.ts`: iterate enabled counties per owner and skip unknown ones.
- Tests: `src/test/county-rules.test.ts`, `src/test/import-provenance.test.ts`, plus updates to `prime-promotion.test.ts` and `autopilot.test.ts`.
- `AGENTS.md`: rules for county registry gating, the county-scoped match key, and coverage never coming from reachability.

## Verification plan
1. Unit tests (vitest, 2 workers): unknown county rejected in rules, evidence, criteria and importer; county-scoped matching (the same parcel ID in two counties gives two parcels); coverage cannot reach `verified`; second-county enable blocked without a DeKalb staging validation.
2. Isolated database tests: a temporary local PostgreSQL loaded with 0000–0007, as in the earlier PR #2 check. Cases:
   - identical import retried gives no new rows
   - changed observation is appended and the parcel is updated
   - two concurrent retries of the same batch give exactly one commit
   - a forced failure mid-batch rolls everything back
   - two owners are isolated
   - owner-entered prices, documents and evidence are preserved
   - ambiguous matches go to owner-only review
   - audit rows are written for every settings change and cannot be edited
3. DeKalb end-to-end staging: run the real importer code against recorded, isolated staging fixtures (saved copies of the source responses, labelled synthetic). Record a `staging_validated` run with batch IDs and hashes. Coverage stays "unverified" for live data.
4. Preview check: the signed-in owner sees DeKalb as Unverified, cannot turn on discovery, and cannot enable a second county. No fixtures are saved to the app database (the existing AGENTS rule).

## Environment boundaries
- Fixtures live only in automated tests, the local throwaway PostgreSQL and the test browser cache. Never in the live database.
- The live database is changed only by migration 0007 after build-mode approval. No row imports or discovery.
- No publishing, no county email, no outreach.

## Owner and platform access needed
- Owner: approve this plan and switch to build mode. Confirm whether "verified" coverage should ever be owner-settable, or only come from a future documented county confirmation.
- Platform: the managed migration tool must accept SECURITY DEFINER functions and triggers (supported). If an isolated draft database is wanted instead of local PostgreSQL, the work should run in a draft with its own test database.

## Open risks
- The unique index on existing parcels may hit legacy duplicates. Those go to owner review and are not deleted.
- Official source responses can change shape. Staging validation proves the code path, not county coverage.
