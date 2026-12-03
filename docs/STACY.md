# AI Stacy — Full Report

Project: **Royalty Estates** (Royal Estates Navigator) · DeKalb County, GA
Status as of 2026-12-02: phases 1–5 merged into `main`, not yet published.
Phase 6 (County Records Autopilot) is building in Lovable.

> Not legal advice — consult a licensed Georgia attorney or legal aid for legal matters.

## Mission

Stacy is the acquisition analyst inside Royalty Estates. Her core rule is
**pennies on the dollar**: find DeKalb County houses where the deed can be
obtained at payment or within a few months, and rank them by the biggest
discount against the county's appraised value.

These are **Prime Estates**: land bank listings, county surplus, tax deeds
past or near the end of redemption, and post-auction leftovers. No auction
bidding. Simple front end, complexity on the back end.

### What counts as a Prime Estate (owner's rules)

Stacy does **not** show the county's full delinquent list. She shows a short
list per county, sometimes just a few properties, that meet all of these:

1. **Post-auction only.** It already went through the tax sale and did not
   sell, or was struck off / bid in to the county or land bank. It is sitting
   in county inventory.
2. **Not going back to auction.** Nothing scheduled for an upcoming sale.
3. **Redemption set.** The redemption period is over, barred, or ends within
   12 months of today.
4. **Pinpoint estimate.** Actual tax sale date, days with the county,
   redemption status, other tax liens, and one all-in cost to get the deed,
   each labelled Verified, Estimated or Unverified.

Everything beyond that (calling the county to confirm the property is still
available, paid lien searches) is the owner's own due diligence.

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

### Phase 4 — Sale prices (commit `ec7307e`)
- Fixed a preview build error (sync summary log rejected `null`).
- Every property shows a **Price Status**: Verified (official source), Estimated, Owner-entered or Unverified.
- **Owner-entered override:** type an asking price and closing costs you got by phone or email on the Property Detail page. Minimum Investment, Equity and ranking recalculate, persist, and are never overwritten by a refresh.
- When a price is Unverified, the detail page and Stacy show the exact county office, phone and URL to call.
- Price and price status are in the CSV **Download list**.
- Result: **0 of 60** have an official published price. The land bank takes proposals, county-owned surplus needs an appraisal package, and tax-sale payoffs sit with the Tax Commissioner. None of these are published online.

### Phase 5 — Post-auction filter and pinpoint estimates (commit `2196872`)
- **30 of 60 qualify** for the default Prime Estates list: 5 land bank and 25 county-owned (direct inventory, not headed to auction).
- **30 tax-sale parcels are hidden** behind a **Show all county records** toggle (off by default). Their tax sale dates are confirmed from county GIS (`SALEDATE`), but GIS can't show whether each one went unsold or sold to a bidder. Their redemption status is labelled **Estimated** from the 12-month window (O.C.G.A. § 48-4-40).
- Each property shows **days with the county** and one headline **Estimated all-in cost to get the deed**, with a confidence label and a list of anything unconfirmed.
- Extra delinquent tax years / FiFas can be entered on the detail page.
- Every property carries a **Check GSCCCA for other liens before buying** flag with a link.
- County rules (redemption length, barment notice, who holds leftover inventory, office contacts) live in `src/lib/county-rules.ts`, ready for more counties.

### Phase 6 — County Records Autopilot (building now)
- Stacy's own inbox: **royalestates28th@gmail.com**, connected through Lovable's Gmail sign-in (the owner signs in; no password stored).
- Stacy drafts **Georgia Open Records Act** requests to the Tax Commissioner, Sheriff tax-sale office, land bank and county surplus. Each waits in an **Outbox — needs approval** until the owner clicks Approve.
- **Auto-ingest:** county replies (PDF, spreadsheet, CSV) are read, and only properties that meet the Prime Estates rules are added, with the email as source. Anything unclear goes to **Needs review**.
- **Coming up watchlist:** parcels headed to auction or with redemption ending in 12–24 months. When one lands with the county or comes within 12 months, Stacy promotes it to Prime Estates and notifies the owner.
- **Schedule:** re-requests each county's list **every quarter** by default, switchable to **every 6 months** per county.
- Activity log of every request, reply and change.

Key code: `src/lib/dekalb.ts`, `src/lib/county-rules.ts`, `src/lib/stacy.functions.ts`,
`src/lib/dekalb-importers.server.ts`, `src/lib/draft-export.ts`,
`src/routes/workspace/properties.$propertyId.tsx`, `src/routes/workspace/documents.tsx`.

## 10-step back-end checklist

What still needs to happen for Stacy to run on her own. Owner steps are marked **(you)**.

- [ ] **1. Publish (you).** Click **Publish** in Lovable so phases 4–6 go live.
- [ ] **2. Refresh county data (you).** Prime Property Index → **Refresh county data**, then confirm the list shows the 30 qualifying properties.
- [ ] **3. Connect Stacy's Gmail (you).** When Lovable asks, sign in to **royalestates28th@gmail.com** yourself. Never type the password into a chat.
- [ ] **4. Approve the first records requests (you).** Review the drafts in **Outbox — needs approval** for the Tax Commissioner, Sheriff tax-sale office, land bank and county surplus, then approve them.
- [ ] **5. Unlock the 30 tax-sale parcels.** When the Sheriff / Tax Commissioner reply with their struck-off / post-auction list, Stacy confirms which parcels went unsold and moves them into Prime Estates. Check **Needs review** for anything she couldn't read.
- [ ] **6. Fill real prices.** Use the county replies, plus calls to the offices Stacy lists, to turn Unverified prices into Verified or **Owner-entered** ones.
- [ ] **7. Confirm barment status.** For tax-sale parcels, get whether a Notice of Foreclosure of Right to Redeem (O.C.G.A. § 48-4-45) has been served, so redemption moves from Estimated to Verified.
- [ ] **8. Decide on GSCCCA (you).** A paid GSCCCA subscription lets Stacy check mortgages, judgments and other liens. Without it, keep checking those by hand before buying.
- [ ] **9. Optional: Street View photos (you).** Add `GOOGLE_MAPS_API_KEY` (Street View Static API) under Project Settings → Secrets.
- [ ] **10. Live test and next county.** Run the Stacy prompt below in a signed-in browser, check the numbers against one property you call the county about, then add the next county's rules to `src/lib/county-rules.ts`.

Before paying for any property, call the county to confirm it is still available and get the exact payoff.

## Prompt for Stacy

Paste this into the "Ask AI Stacy" box after the county data has loaded:

```
Stacy, give me my Prime Estates list for DeKalb County.

Only show post-auction properties sitting with the county or land bank that are not going back to auction, where redemption is over or ends within 12 months. No vacant land. Don't give me the full county list.

Rank them pennies on the dollar, biggest discount first. For each one show:
- Address and parcel ID
- Tax sale date and days with the county
- Redemption status and date
- Estimated all-in cost to get the deed (with confidence label)
- County appraised value and estimated equity
- Other lien flags
- Every remaining step before the deed is mine
- Source link

Mark anything you can't verify as Unverified. Don't guess numbers. Then tell me the top 3 to go after first and why, and who to call to confirm each one.
```

## Known gaps

- No county source publishes prices online; prices come from records requests, calls, or owner entry.
- County GIS can't tell whether a tax-sale parcel went unsold or sold to a bidder; the Sheriff / Tax Commissioner lists can (phase 6).
- Redemption for tax-sale parcels is Estimated until barment status is confirmed.
- The Tax Commissioner Excess Funds list is PDF only; upload it manually in Documents (or via phase 6 replies).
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
