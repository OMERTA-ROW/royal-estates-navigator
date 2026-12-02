# AI Stacy — Full Report

Project: **Royalty Estates** (Royal Estates Navigator) · DeKalb County, GA
Status as of 2026-12-02: all three build phases merged into `main`, not yet published.

> Not legal advice — consult a licensed Georgia attorney or legal aid for legal matters.

## Mission

Stacy is the acquisition analyst inside Royalty Estates. Her core rule is
**pennies on the dollar**: find DeKalb County houses where the deed can be
obtained at payment or within a few months, and rank them by the biggest
discount against the county's appraised value.

These are **Prime Estates**: land bank listings, county surplus, tax deeds
past or near the end of redemption, and post-auction leftovers. No auction
bidding. Simple front end, complexity on the back end.

## What's built

### Phase 1 — Live county data
- DeKalb Regional Land Bank Authority listings (direct application, no auction)
- DeKalb County GIS county-owned residential property
- DeKalb County GIS delinquent tax and tax-sale parcels, with 12-month redemption deadlines
- DeKalb IASWorld parcel records for address, size and appraised value; commercial filtered out
- **Refresh county data** button and 30/60/90-day redemption alerts
- Stacy cites each record's source and retrieval time

### Phase 2 — Ranking, search, maps, export
- Discount score: asking price (or back taxes) vs county appraised value (`TOTAPR1`, falling back to `CNTASSDVAL`)
- Ranking: Ready Now first, then biggest discount
- Live web search for Stacy with cited links
- Google listing search link, Google/Apple directions
- Optional Google Street View photos (needs `GOOGLE_MAPS_API_KEY` secret)
- OpenStreetMap/Leaflet map, free US Census geocoder, distance from your location
- **Download list** (CSV)

### Phase 3 — Equity, Prime Estates, documents
- **Minimum Investment** headline with a step-by-step breakdown: purchase or tax payoff, county taxes/fees/interest, recording and closing, quiet title if needed. Grand total always visible, plus **Estimated Equity** (appraised value minus total investment). Every figure is labelled an estimate; unknowns are marked Unverified.
- **Prime Estate** badge with every remaining step listed
- Watermarked DRAFT documents (PDF/DOCX), each with where and how to file:
  - Land bank application
  - Deed transfer and PT-61 checklist
  - Notice of Foreclosure of Right of Redemption (O.C.G.A. § 48-4-45)
  - Quiet title petition outline (O.C.G.A. § 23-3-60)
  - Trust/LLC title-holding outline
  - Simple will and estate-planning checklist
- Web research on GSCCCA e-filing, trusts, LLCs, wills and legacy planning
- Nothing is filed or submitted automatically

Key code: `src/lib/dekalb.ts`, `src/lib/stacy.functions.ts`, `src/lib/draft-export.ts`,
`src/routes/workspace/properties.$propertyId.tsx`, `src/routes/workspace/documents.tsx`.

## Getting started

1. Sign in.
2. Open **Prime Property Index** and click **Refresh county data**. Until this runs, Stacy has no properties to show.
3. Optional: add `GOOGLE_MAPS_API_KEY` (Street View Static API) under Project Settings → Secrets.
4. Publish when happy.

## Prompt for Stacy

Paste this into the "Ask AI Stacy" box after the county data has loaded:

```
Stacy, give me my Prime Estates list for DeKalb County.

Only show houses I can get the deed to now or within 90 days: land bank, county surplus, and tax deeds past or near the end of redemption. No auctions, no vacant land.

Rank them pennies on the dollar, biggest discount first. For each one show:
- Address and parcel ID
- Minimum Investment (estimate)
- County assessed value
- Estimated equity
- How soon I can get the deed
- Every remaining step before the deed is mine
- Source link

Mark anything you can't verify as Unverified. Don't guess numbers. Then tell me the top 3 to go after first and why.
```

## Known gaps

- The Tax Commissioner Excess Funds list is PDF only; upload it manually in Documents.
- qPublic is bot-protected, so IASWorld is used instead.
- GSCCCA deed and lien images need a paid subscription.
- MLS comps need licensed credentials.
- "Prime Estate" does not always mean the deed comes at payment: land bank board approval and quiet title may still be needed.
- Not yet live-tested in a signed-in browser.

## Next round

- Homestead exemption status per property
- HOA management (dues, rules, notices, violations)
- HOA contracts, covenants (CC&Rs) and affidavits
- Signature documents, e-signatures and e-notary
- E-filing through a registered filer account, with owner approval on every submission

## Future

- Expand beyond DeKalb to all US counties, then other countries such as Japan
- Buying through the site (needs legal and payment setup)
