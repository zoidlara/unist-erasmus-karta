# Idea 3 — Airline route map of Erasmus connections

Status: **working prototype with mock data**, round 2 (2026-11-27). The spec below is unchanged; what the build does differently is listed under "Where the build differs from the spec".
Related: [data model](../docs/data-model.md) · [technology & integration](../docs/technology-and-integration.md) · [idea 2 (subway map)](../idea2/README.md)

---

## How to run / prototype status

```bash
cd idea3
npm install
npm run dev          # http://localhost:5174 (strictPort)
```

Other scripts: `npm run build` (static build in `dist/`), `npm run check` (svelte-check / TypeScript), `npm run mock` (regenerate the mock data), `npm run geo` (regenerate the map shapes).

> Requires Node.js. On this Mac it's on the default `PATH` (v26 LTS linked into `~/.local/bin`). From the repo root, `.claude/launch.json` config `idea3` starts the same dev server.

Append `?reduced-motion` to the URL to force the reduced-motion path without changing OS settings.

### What's in the folder

| Path | What |
|---|---|
| `scripts/generate-mock.mjs` | Seeded generator (default seed `20261126`, override with `SEED=…`). Same seed gives byte-identical output. Writes `data/erasmus-mock.json` following [data-model.md](../docs/data-model.md): 6 regions, 45 countries (44 partner countries + HR), UNIST + 15 units, 128 real partner universities with real coordinates in 100 cities, 249 agreements. Each agreement has a UNIST unit (or `HR SPLIT01` = "Sveučilište (zajednički)") on side `a`. 78 partners are linked to more than one unit. |
| `scripts/build-geo.mjs` | Builds `data/world.topo.json` from the `world-atlas` npm package: Natural Earth **1:50m** for Europe + North Africa + Turkey + Caucasus, **1:110m** for the rest of the world. 345 KB raw / 114 KB gzipped. |
| `src/lib/data.ts` | Types for the data model, plus derived structures: units, cities (`city.en + country`), per-city agreements, distance from Split. |
| `src/lib/geo.ts` | Projection (Natural Earth, rotated −15°, full world, framed on Europe), great-circle arcs with an extra bow, fit/edge maths. |
| `src/lib/bundle.ts` | Route geometry: the flow tree (corridors → country trunks → branches) and the direct arcs. |
| `src/lib/state.svelte.ts` | Shared UI state (Svelte 5 runes) and URL-hash sync (`#city=Bologna-IT&unit=fesb,efst`). |
| `src/lib/i18n.ts` | Croatian UI strings + Croatian plural rules + ISCED field names. The `en` dictionary is a typed stub. |
| `src/components/` | `MapView` (SVG + d3-zoom), `Panel`, `Search`, `DestinationCard`. |
| `screenshots/` | Screenshots from the verification run (desktop 1280×800 and mobile 375×812). |

### What works (checked in the browser pane at 1280×800 and 375×812)

- **Intro:** Split is pre-selected with a pulsing navy ring. Routes grow out of Split trunk-first: trunks, then the junctions where they split, then the final branches (≈1.8 s total). Destination dots pop in as their branch lands, and a dot travels once along each single great-circle arc. Under `prefers-reduced-motion` (or `?reduced-motion`): no pulse, no drawing, no travelling dots, no camera flights; routes fade in.
- **Routes, "Po državama" (default):** a flow tree instead of one arc per city (`src/lib/bundle.ts`). Each country with several cities gets one **trunk** that splits into branches just before its nearest city. Countries and single cities that head the same way (within 24°) share a **corridor** out of Split, and corridors split again recursively, like a river delta. Every trunk and corridor is drawn as **parallel region-coloured strands**, one per region, like idea 2's bundled tracks. Each strand is as wide as that region's agreements need (√, 1.5–6 px), with a light seam between strands. Strands are ordered across the bundle by where their destinations lie, so at a junction each one peels off to its side without crossing: a branch starts exactly where its region's strand sat in the parent bundle, then eases into its own place. Final branches into a city stay thin and slightly transparent, so the trunks carry the hierarchy. Hovering or selecting a city highlights only its own strand along the whole path; the other strands in the same corridor dim. Every curve leaves Split turning the same way (a consistent swirl), and a branch leaves its junction along the trunk's direction. That way neighbouring routes bend in parallel instead of crossing. A light casing under each line separates overlaps. Destinations over 3,200 km away (USA, Canada, Japan, Korea, Australia) stay single great-circle arcs, thin and at reduced opacity in this view so they don't cut across the European routes. The default view draws 163 strand paths instead of 100 overlapping arcs. When hovering a unit row, the tree doesn't restructure; destinations outside the current filter appear as thin dashed preview arcs.
- **Trunks only at Europe zoom:** in the bundled view, with more than 30 destinations visible and the map near the Europe frame (< 1.6× its zoom), the final branches (junction → city) fade out. Trunks end in a small solid junction dot, and city dots stand on their own. Branches return:
  - when zoomed in;
  - for a hovered or selected city (its whole path shows);
  - for the destinations of a hovered unit row;
  - when the filter leaves 30 destinations or fewer (e.g. PMFST with 20).

  Country junctions sit just before each country's own cluster of cities (back from the centroid by ~1.3× the cluster radius), so trunks run all the way to the country. Portugal's trunk, for example, now reaches the border instead of stopping near Madrid. All of UNIST at Europe zoom: 72 of 163 strands visible plus 28 junction dots.
- **Routes, "Izravno":** the first-round view (one great-circle arc per destination) is still one click away in the map toggle, for comparison. It's kept in the URL as `lines=direct`.
- **Lines are not interactive.** Only destination dots and list rows respond to hover and tap. Hovering a dot highlights its whole path through the tree (trunk → junction → branch) and dims the rest. Dot size scales with partner universities; fill is white for EU and orange for non-EU, as in idea 2.
- **Right panel (redesigned):** pill search, then a navy **departure board** ("Polazište · Split") with split-flap counters for destinations, partners and agreements, which update live with the filter. Below it, two tabs:
  - **Sastavnice:** rows whose background bar shows the number of destinations. Cijeli UNIST is the default; selection is multi-select, and hovering a row previews its routes.
  - **Odredišta:** sortable by count or grouped by country, each row with a mini route glyph (region colour, EU/non-EU dot).

  Active filters show as removable chips (FESB ×, Poništi) above the tabs, so the filter stays visible on both tabs. A destination shared by several selected units gets a ×N badge, both on the map and in the list. The type is Archivo (self-hosted, the same family as idea 2), with the expanded width used for "Split", city names and numbers.
- **Hover tooltip:** "Split → Milano · 2 sveučilišta · 2 sporazuma", with correct Croatian plurals.
- **Destination card (redesigned):** tapping a dot or a list row opens it, and the map flies to fit Split + the destination.
  - **Boarding pass header:** Split → city with a dashed flight arc in the region colour, then universities, agreements and distance in km, then EU/non-EU and region.
  - **"Koje sastavnice vode ovamo":** a link diagram with UNIST units on the left, the city's partner universities on the right, and one curve per agreement. Hovering a unit or a university lights only its links; clicking a university scrolls to its details.
  - **Partner details:** local name, Erasmus code, website, and per agreement a unit pill, ISCED field chips, levels, places × months, mobility types and validity.

  With a unit filter active it says "Prikazano za FESB. prikaži sve". Escape or "← Sva odredišta" closes it.
- **Off-map indicators:** at Europe zoom, non-European destinations show as pills at the map edge pointing along the Split → destination direction ("Japan · 1 ➜"). Clicking one zooms out to show Europe and that destination, and opens its card if the country has a single city. They hide once you zoom in past ~1.45× the Europe frame.
- **Pan/zoom:** drag, wheel/pinch, + / − buttons and "fit to routes". Fit frames the visible European routes; world ones stay as indicators. Zoom limits run from the whole world to about 10× the Europe frame.
- **Semantic label density:** greedy collision-free labels, biggest destinations first. Measured: 11 labels at the Europe frame, 66 when zoomed to the Adriatic. Hovered and selected cities are always labelled.
- **Search:** diacritic-insensitive ("krakow" finds Krakov), over cities (HR + EN names), universities (EN, local name, short name, Erasmus code), countries and UNIST units. Arrow keys and Enter work. A city or university opens the card (and highlights that university). A country flies to its cities. A unit sets the filter. If the result is outside the current filter, the filter resets to all of UNIST.
- **URL hash and Back:** every filter or card change pushes a history entry. Back and Forward step through card → filter → default and restore the state. Deep links like `#city=Lisbon-PT` open straight into the card.
- **Mobile (< 768 px):** the panel becomes a bottom sheet with a drag handle. It has three snap heights: peek (184 px: search + the top of the departure board), half (52 %) and full. Tapping the handle cycles through them, and opening a card (also from a link) raises it to half. Camera fits leave room for the sheet. Zoom buttons move top-right.
- **Keyboard and screen reader:** city dots are focusable buttons with full `aria-label`s ("Milano, Italija (EU, Mediteran): 2 sveučilišta, 2 sporazuma"), and Enter/Space opens the card. The panel lists are real buttons with `aria-pressed`. Search is an ARIA combobox.
- **Demo data badge** on the map (with an explanatory tooltip). Everything is served locally, with no external requests. Archivo is bundled via `@fontsource-variable/archivo`.
- **Console:** no errors or warnings in the final run. `svelte-check`: 0 errors, 0 warnings.
- **Budget (production build, gzipped):** JS 69 KB (budget ~150), CSS 5 KB, data 14 KB (~70), map shapes 114 KB (~150). Font: Archivo Latin + Latin-ext woff2, about 176 KB uncompressed; browsers fetch only the subsets a page uses. Shapes and data are fetched after the page loads.

### Known issues / not done

- **Edge indicators can sit on top of map content** on narrow screens and when zoomed far out (e.g. "Južna Koreja" near Split's latitude on the right edge). Pills on the same edge are spread apart, but pills on different edges can still touch near corners.
- **Dense cluster around Split** (Mostar, Sarajevo, Banja Luka, Ljubljana…) is hard to hit at Europe zoom; zooming in solves it. Neighbouring countries are too close to Split to bundle, so they stay as short individual branches.
- **Dev server start (this Mac, 2026-11-27):** started as a background job without a terminal, `npm run dev` (npm 11 / Node 26) hung before Vite printed anything. Running `node node_modules/vite/bin/vite.js` inside `idea3/` works (it serves on 5174 but prints no ready line when it has no terminal). The app's preview launcher also moved the port to 5175 while Vite is pinned to 5174 with `strictPort`, so it waited forever. Not investigated further. In a normal terminal, `npm run dev` should behave as usual.
- **Trunks-only thresholds** (1.6× zoom, 30 destinations) are first guesses; worth tuning with real data. City dots without a visible line can read as "not connected" until hovered.
- Strand seams are only ~1 px, so they read best on a high-DPI screen or when zoomed in. Judged in an enlarged render in the browser pane (`screenshots/16-*`, `17-*`), not on a real phone.
- Junction positions are derived from the visible destinations, so trunks shift slightly when the filter changes.
- The map doesn't re-fit when the mobile sheet is dragged from half to full; it only accounts for the sheet when it flies somewhere.
- The browser pane reports the page as hidden, so screenshots sometimes lagged a few seconds behind the DOM. State was always confirmed through the DOM, but animation smoothness was **not** judged by eye on a real device.
- Not built (out of scope or v2): field/level filters, English strings, the plane-icon variant (D8), Web Component wrapper, shared `src/core`, Vitest/Playwright tests.

### Where the build differs from the spec

1. **Zoom-out limit is the whole world**, not "all of Europe" (§5.6). The off-map click has to zoom out somewhere, so the §6 "world later" step is effectively already on. The default and "fit" views are still Europe-framed.
2. **Off-map indicators show partner universities per country** ("Japan · 1") rather than agreements. The spec's example number wasn't defined.
3. **Search lives at the top of the panel/sheet**, not floating over the map on mobile (§4 mobile sketch). At peek height the sheet shows search + Split totals, so it is still one tap away.
4. **Legend** (EU / non-EU + 6 region colours) added at the bottom right of the map on desktop. It isn't in the spec, but colour + text is needed for "never colour-only" (§8). Hidden on mobile, where region and EU status are in the card and the `aria-label`s.
5. **Map frame:** the Natural Earth projection is rotated to 15° E, so Europe sits near the centre meridian and the far east stays on the same side.
6. **Mock data uses 128 partners / 100 cities / 44 countries** (target was ≈120 / ≈40). 8 destinations are outside Europe: Urbana-Champaign, San Diego, Toronto, Tokyo, Seoul, Melbourne, Amman, Rabat. Rabat and Amman fall inside the Europe frame, so they appear as normal dots, not edge pills. Multi-university cities include Milano (3), Rim (3), Madrid (4), Barcelona (3), Lisabon (3), Beč (3), Krakov (3), Mostar (2).
7. **Unit keys in the URL** are the last part of the unit's institution id (`HR SPLIT01-fesb` → `fesb`, UNIST-level → `central`). Units have no Erasmus code of their own, so their ids are our own slugs.
8. **Lines don't respond to hover or tap** (changed 2026-11-27 at the user's request; §5.4 said arcs were tappable). Dots and list rows are the only targets.
9. **Routes are bundled by default** (§5.2 said one arc per destination city), as parallel region-coloured strands. The one-arc view is kept as "Izravno".
10. **Units and destinations are tabs** in the panel instead of one long stacked list (§5.3). Active filters show as chips above the tabs.

### Open questions hit while building

- **What does the edge-pill number mean:** partners, agreements or places? (Same question as idea 2 Q5.)
- **Arc weight by agreements vs partners:** with mock data most cities have 1–3 agreements, so widths vary little. Real data may need a different clamp.
- **Should Rabat / Amman (on-map but "Ostatak svijeta") count as "non-European"** for indicators and the "fit" view? Right now indicators use the region (`svijet`) and only appear when the dot is actually off-screen.
- ~~Faculty ids / unit-agreement data~~ **Answered 2026-11-27:** real university and connection data will be supplied later; the mock ids are placeholders.
- **Shared docs:** the [data model](../docs/data-model.md) could add a note that sub-unit ids are slugs when there is no Erasmus code, and that `meta` may carry a `seed`/`note` for mock files. I haven't edited it (shared file).

---

## Decision log

- **2026-11-26: data scope is UNIST agreements only.** Every connection starts in Split, so we drop "pick any city as origin" and "fly on from here". **Split is always the origin.**
- **2026-11-26: layout.** Split is selected from the start, and the **university list sits in a panel on the right**. With UNIST-only data, the "universities in Split" are UNIST's units: its faculties, the Arts Academy and the university departments. Picking one filters the routes.
- **2026-11-27: round 2 feedback.** (1) Hovering a line does nothing; only destination cities respond. (2) The destination card must show clearly which UNIST units lead to which universities, hence the link diagram. (3) Untangle the lines: bundle routes into country trunks that split at the end, and avoid crossing arcs, hence the flow tree. (4) The panel works but looked basic, hence the redesign. Real data (universities and connections) will be supplied later.
- **2026-11-27: trunks only at Europe zoom.** Final branches are hidden when zoomed out with many destinations; they appear on zoom, hover, unit preview or a small filter.
- **2026-11-27: strands.** Trunks and corridors are drawn as parallel region-coloured strands (instead of navy for mixed corridors), so region colour is kept all the way from Split to each city.

## 1. The idea in one paragraph

A geographic map of Europe (later the world) styled like an **airline route map** in an in-flight magazine. **Split is the hub airport**, already selected when the map opens, and curved "flight" arcs animate out of it to every city where UNIST has partners. A **panel on the right lists the UNIST faculties/units in Split**. Picking one (or several) filters the arcs down to that unit's destinations. Tapping a destination city shows which partner universities are there and which UNIST units are connected to them.

Where idea 2 is abstract (regions/lines, geography ignored), idea 3 is **geographic**: distance and direction are real, which is what makes it feel like travel.

## 2. Reference look & feel

Think of the route map at the back of an airline magazine, or the "where we fly" page of an airline website:

- Muted, flat land shapes, light sea, thin country borders, **no** roads/terrain/satellite imagery.
- Destinations = small dots, sized by number of partner universities; city labels only for relevant cities.
- Routes = thin **great-circle arcs** bowed outwards, all leaving Split; the destination end gets a dot.
- Split glows / pulses softly as the hub.
- Same palette and type as idea 2 (beige land, navy ink, region colours) so both views feel like one product.

## 3. User stories

1. As a student in Split, I land on the map with **Split already selected** and see arcs to every city where UNIST has partners.
2. In the right panel I see the list of UNIST faculties/units. I tick *FESB* and the map shows only FESB's destinations.
3. I tap **Lisbon** and see which universities in Lisbon are partners, through which faculty, in which fields, how many places.
4. I search for "Kraków" (or a university name) and the map zooms to it and opens its card.
5. Later: I filter by field of study (e.g. *Engineering*) and study level (*Master*), and the arcs update.

## 4. Layout

```
Desktop (≥ 1024 px)
┌─────────────────────────────────────────────┬────────────────────────────┐
│                                             │ 🔍 Search city / university │
│                                             │ ─────────────────────────── │
│               M A P                         │ ✈ SPLIT · Sveučilište u     │
│      (Split highlighted, arcs out)          │   Splitu                    │
│                                             │ 38 cities · 120 partners    │
│                                             │ ─────────────────────────── │
│                                             │ Universities / faculties    │
│                                             │ ☑ All of UNIST              │
│                                             │ ☐ FESB               42 →   │
│                                             │ ☐ Ekonomski fakultet 35 →   │
│ [+][−]                                      │ ☐ Medicinski fak.    18 →   │
│ [⤢ fit]                                     │ ...                         │
│                                             │ ─────────────────────────── │
│                                             │ Destinations (by count)     │
│                                             │  Ljubljana · Graz · ...     │
└─────────────────────────────────────────────┴────────────────────────────┘

Mobile (< 768 px)
┌─────────────────────┐
│ 🔍  ✈ Split          │
│                     │
│        MAP          │
│                     │
├─────────────────────┤
│ ▬ (drag handle)      │  ← bottom sheet: same content as the right
│ Faculties: 16        │     panel; peek height by default, drag up
│ FESB · Ekonomski ... │     for the full list and destinations
└─────────────────────┘
```

When a destination is selected, its **destination card** takes over the top of the right panel (with a "← back to list" link). On mobile it opens in the bottom sheet.

## 5. Interactions in detail

### 5.1 Intro
- The map opens framed on Europe, with Split highlighted. Arcs draw out of Split staggered by distance (near first, ≈1–1.5 s total), and destination dots pop in as each arc lands.
- Skipped with `prefers-reduced-motion` (arcs fade in).

### 5.2 Arcs ("flights")
- One arc per **destination city** (Split → city), aggregated from all agreements with universities in that city.
- **Arc thickness / opacity** ~ number of agreements (clamped so Ljubljana or Rome doesn't dominate).
- **Arc colour** by destination region (same 6 colours as idea 2).
- Shape: great-circle path with a slight extra bow, so short hops (Split → Mostar, Split → Ljubljana) still read as arcs.
- Draw animation: dash offset from Split to the destination; optionally a small **dot travelling along** each arc once. Subtle pulse on hover only (constant motion everywhere gets tiring).
- Dense areas (15 Italian cities) → arcs slightly fanned, labels only for the top N destinations until zoomed in.

### 5.3 Right panel: universities in Split (UNIST units)
- List of UNIST units with at least one agreement: faculties, Arts Academy, university departments. Agreements signed at university level are shown under **"Sveučilište (zajednički)"**.
- Each row: name, number of destinations, small bar.
- **"All of UNIST" selected by default.** Selecting one or more units filters arcs to the union of their destinations. A destination shared by several selected units gets a small count badge.
- Hovering a row previews its arcs (others dim) without committing the filter.
- Below the list: **destinations list** (by count or alphabetically, grouped by country). It doubles as the accessible, non-visual version of the map.

### 5.4 Hover / tap on a destination (city dot, arc, or list row)
- Hover: arc and destination highlighted, others dim; tooltip *"Split → Bologna · 2 universities · 5 agreements"*.
- Tap: the map zooms gently towards the route, and the **destination card** opens in the right panel:
  - City, country, EU / non-EU
  - Partner universities in that city, each with: which UNIST unit(s) hold the agreement, fields of study, levels, places, duration, link
- Selected destination is kept in the URL hash (`#city=Bologna-IT&unit=fesb`), so a view can be shared and the browser back button works.

### 5.5 Filters (v2, shared with idea 2)
- Field of study (ISCED-F 2013 broad fields), study level (BA / MA / PhD), mobility type (studies / traineeship / staff teaching / staff training), academic year.
- Shown as chips under the university list; arcs and counts update live.

### 5.6 Map navigation
- Pan (drag), zoom (wheel, pinch, +/- buttons), "fit to routes" button.
- Zoom limits: from "all of Europe" to "a region". No street-level zoom (we're not a navigation map).
- Semantic zoom: at Europe level only big destinations are labelled; zooming in reveals more labels and separates overlapping arcs.

## 6. Europe now, world later

- Use a **world projection from day one** (e.g. Equal Earth / Natural Earth) and simply **start zoomed to Europe**. Going global later = loosen the zoom-out limit + load world-level country shapes. No re-architecture.
- Non-European destinations (USA, Japan, Australia...) in the Europe phase: shown as **"off-map" arrows at the map edge** with a label (*"Japan · 9 →"*), clicking zooms out to show them. This also previews the world version.

## 7. Data needed (on top of idea 2)

- **Coordinates for every partner university** (lat/lon). Cities are derived by grouping universities by city + country; geocoded once at import time, stored in the data file.
- City display names in HR + EN (`Lisabon` / `Lisbon`, `Beč` / `Vienna`, `Rim` / `Rome`).
- **Which UNIST unit holds each agreement**, needed for the right-hand list. To confirm with the international office.
- Everything else is the same dataset as idea 2. See [data model](../docs/data-model.md).

## 8. Accessibility

- Map is decorative-plus; the **right-panel lists are the canonical, accessible representation** (keyboard and screen reader friendly).
- City dots focusable; Enter opens the destination card.
- `prefers-reduced-motion`: no camera moves or drawing animation, arcs appear with a fade.
- Never colour-only: region also in text, EU/non-EU labelled.

## 9. Mock data

Same mock file as idea 2 (UNIST + its units, ≈120 partner universities in ≈40 countries), with:
- Real-world **coordinates** for each partner.
- At least **3 destination cities with several partner universities** (e.g. Milano, Madrid, Lisboa), so the destination card has a real list.
- 5–8 **non-European** destinations to test the off-map edge indicators.
- Units of very different sizes, so filtering visibly changes the map.

## 10. Remaining choices (defaults in bold, change any time)

| # | Question | Default |
|---|---|---|
| ~~D1~~ | ~~Data scope~~ | **Resolved:** UNIST only, Split is the fixed origin. |
| D2 | What counts as a connection: signed agreements (IIAs) or exchanges that actually happened? | **Signed agreements** (what a student can apply for). Mobility counts could come later as an extra layer. |
| D3 | Right panel: faculties as a flat list, or grouped (faculties / academy / departments)? | **Flat list sorted by number of destinations**, with a small type tag. |
| D4 | Arc colour | **Region colours.** |
| D5 | Arc weight | **Number of agreements, clamped.** |
| D6 | Map style | **Flat illustrated** (own vector shapes, no tiles, no API keys). |
| D7 | One widget with two views (map ⇄ subway) sharing the selected faculty/destination? | **Yes.** Selecting FESB in one view keeps it selected in the other. |
| D8 | Moving icon along arcs | **Dot only, once per draw.** Try a plane icon in the prototype for comparison. |
| D9 | Narrow embeds (text column) | Panel collapsible; **below 768 px it becomes a bottom sheet.** |
