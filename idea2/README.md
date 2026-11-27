# Idea 2 — "Linije iz Splita" (interactive subway map)

Status: **working prototype with mock data** (2026-11-26). The spec below is unchanged; how the build differs from it is listed in the next section.

## How to run / prototype status

```bash
cd idea2
npm install
npm run dev          # http://localhost:5173 (strictPort; idea3 uses 5174)
npm run mock         # regenerate data/erasmus-mock.json (seeded, same output every run)
npm run check        # svelte-check / TypeScript
npm run build        # production build into dist/
```

Requires Node.js (installed on this Mac as v26.13.1 LTS in `~/.local`, linked into `~/.local/bin`). From the repo root, `.claude/launch.json` config `idea2` starts the same dev server.

Two pages:
- **http://localhost:5173/** — agreements (the original prototype).
- **http://localhost:5173/godine.html** — **mobilities per year 2021–2024** (added 2026-11-27): the same subway map, but numbers are people who went (like the video), with a year bar (2021 · 2022 · 2023 · 2024 · Sve) and a ▶ button that plays through the years. Each page links to the other in the header.

Useful URLs: `#unit=fesb` (faculty hub), `#country=IT` (country hub), `#unit=fesb&country=PL`, `#uni=D%20BONN01` (opens a card; the country is added automatically), `godine.html#year=2022&country=IT`, `?motion=reduce` (forces reduced motion for testing).

**Layout of the code**

| Path | What |
|---|---|
| `scripts/generate-mock.mjs` | seeded generator → `data/erasmus-mock.json` (exact `docs/data-model.md` shape, lat/lon for every institution, so idea3 can reuse it) |
| `src/lib/data.ts` | load + derived views: `Model.hubData(state)` builds the three hub types, `searchIndex()` |
| `src/lib/layout.ts` | the fan layout (§5.1) — pure geometry, HubData in, coordinates out |
| `src/lib/subway.ts` (+ `subway.css`) | D3 renderer: intro, re-centre transition (§4.5), pan/zoom, keyboard, station complex |
| `src/lib/route.ts`, `i18n.ts`, `motion.ts` | URL-hash state, HR dictionary (EN stub), reduced-motion helper |
| `src/App.svelte`, `src/ui/*` | Svelte 5 shell: header + breadcrumb, search, details card / bottom sheet, zoom controls, legend |

**Mock data:** 127 real partner universities in 45 countries (6 regions), 255 invented agreements, UNIST + 16 units (11 faculties, UMAS, 4 university departments). Edge cases from §8 are all present: Italy with 25 universities; Italy/Spain/Poland 10+; many countries with exactly 1; 60 partners with a single agreement and 67 shared by several units (interchanges); Bonn's long name; Greek / Cyrillic / Georgian / CJK / Arabic local names and Polish/Czech/Turkish diacritics; PRAVST has no partners in Sjever i Baltik or Ostatak svijeta, KBF only in three regions. Also for idea3: Milano 5, Rim 5, Madrid 4, Lisabon 3 partners; 9 partners outside Europe. Erasmus codes are best-effort (non-European partners use `x-…` slugs).

**Years page (`godine.html`)**

- Data: each agreement got an optional `mobilities` field, e.g. `{"2022": 3, "2024": 1}` (people per calendar year). docs/data-model.md lists `mobilities` as "optional later" without a shape; this is a proposal. Generated with its own seeded RNG stream, so all other mock data is byte-identical to before (idea3 is unaffected). Mock totals grow like a post-pandemic recovery: 68 (2021) → 216 → 404 → 526 (2024); an agreement only has mobilities from its `validFrom` year on.
- Station number = mobilities in the selected year (or the whole period for "Sve"); station size uses one scale per view across all years, so years are comparable. Countries / universities with 0 in that year are hidden, regions or faculty lines with 0 stay faint. Slots, rows, line lengths and the faculty list come from the whole period, so changing the year **never moves the camera**: the lines redraw out of Split in place (the same animation as the faculty filter). Works the same in a country hub (one line per faculty).
- The faculty list shows each faculty's mobilities in the selected year; the details card adds "Mobilnosti po godinama" per agreement (selected year highlighted) and the total.
- ▶ plays 2021 → 2024 (≈2.3 s per year) and stops on 2024; the whole run is one browser-history entry. The year is kept in the URL (`year=2023`) and survives every navigation.
- Implemented as `Model` mode `'years'` (`homeHubYears` / `countryHubYears` in `src/lib/data.ts`), `src/ui/YearBar.svelte`, entry `src/main-years.ts`. The agreements page is unchanged.
- Open questions: count per calendar year or academic year (`2023/24`)? outgoing only, or also incoming? student vs staff split (the video showed staff only)? whether "Sve" should be the default or the latest year.

**What works (checked in the browser at 800×600 desktop and 375×812 mobile, no console errors)**

- Intro: the hub ring scales in, lines draw out of Split one after another, stations pop in as the drawing head passes, numbers count up, line names fade in. It can be skipped by the first tap or the "Preskoči animaciju" button.
- Fan layout for any hub: bundled lines, 45° bends with a constant perpendicular gap, a straight middle line for odd line counts, stations spread to a common right edge, radius by √count, white EU / orange non-EU fill, labels at −40°.
- Three hub types: UNIST (regions → countries); a faculty filter on the Split hub; a country (one line per faculty, universities as stations, "← Split" stub back). The faculty filter is kept when you open a country (`Split › FESB › Italija`).
- **Faculty filter (changed 2026-11-27 after review):** the "Fakulteti i odjeli" list is always open left of Split, with a "Svi" row on top. Picking a faculty does not ride to a new hub, and **the camera does not move**. The filtered map keeps the full network's geometry: every region keeps its row and line length, and every country keeps its slot. So a filter only hides countries, changes counts and fades regions without partners (e.g. PRAVST: Sjever i Baltik, Ostatak svijeta). The change plays the line-drawing animation in place: lines redraw out of Split, stations pop in, counts tick up. Small faculties (≤ 12 partners) show universities instead of countries on the same fixed lines. Picking the active faculty again, "Svi", or the Split hub clears the filter. Hovering the list no longer fades it.
- Re-centre transition: focus (dim) → camera ride with a train dot → station grows into the hub ring → new lines draw → camera settles. Interrupting it with a new tap, back button or breadcrumb snaps to a clean state and starts from there (tested mid-ride and mid-draw).
- University card: a right-hand panel on desktop and a bottom sheet under 640 px, with agreements grouped by faculty (fields, levels, places, duration, mobility types, validity). The filtered faculty comes first.
- State lives in the URL hash, so the back button, breadcrumb and shared links all work. Invalid params are cleaned up.
- Search (diacritic-insensitive: "lodz" finds Łódź) for countries, faculties and universities. A university result jumps to its country hub and opens the card.
- Pan / zoom / pinch (d3-zoom) with bounds, plus +, − and fit buttons. Keyboard: Tab to a station, arrows move along or between lines, Enter activates, Escape/Backspace goes back. A live region announces each hub.
- Reduced motion: no intro and no camera ride; hubs swap with a short cross-fade.
- Adaptive level of detail (§5.3 C): faculty hubs with ≤ 12 partners (KBF, PFST, UMAS, KIFST, departments) show universities directly.
- Empty combination (`#unit=pravst&country=IS`): hub + stub + "Nema partnera PRAVST u državi Island" with a link back. Loading shows a skeleton ring, and a load error shows a retry button.
- Build: 56 KB gzipped JS, 15 KB gzipped data.

**Where the build differs from the spec**

1. URL format is `#unit=fesb&country=IT&uni=<id>` rather than `#hub=country:IT`. The breadcrumb is always derived as Split › unit › country.
2. No line wrapping (§5.1 step 4). Spacing compresses to 62 px and the user zooms or pans instead. The video-sized hubs never needed it.
3. Country hub: universities sit in **shared columns**, so the same university lines up vertically across faculty lines. An interchange is shown as an ink ring around the station, and a dotted connector appears only on hover, focus or selection. Always-on connectors were tried and were far too noisy with Italy's 15 lines.
4. Station complex: an always-open column of faculty stations to the left of the hub that acts as a **filter**, not a hub (§4.3 said "UNIST faculty" is its own hub with a re-centre transition; after review the faculty is a filter on the Split hub: fixed geometry, no camera move, lines redraw in place). Agreements signed by UNIST as a whole appear only in the country view, as a "Sveučilište (zajednički)" line.
5. Numbers: countries show partner universities (Q5). University stations show the total number of UNIST agreements with that university, unfiltered, so interchanges also read as bigger.
6. Mobile (§5.2): kept the horizontal layout and added a "readable" camera instead of rotating to vertical. On narrow screens the zoom never drops below 0.62; the hub is pinned left and the user pans right. The fit button still shows everything.
7. Desktop details card is a fixed right panel, not a popover next to the station. The camera centres the station in the free area left of it (or above the bottom sheet).
8. Faculty line colours are hard-coded in `src/lib/data.ts`, because the data model has no colour for institutions.
9. Going back to a hub that isn't on screen (a breadcrumb jump) cross-fades in place. Going back from a country rides along the "← Split" stub.
10. Out of scope as agreed: filters, list view, EN strings (dictionary prepared, only partly filled), Vitest/Playwright tests.

**Open questions found while building**

- **Dense country hubs.** Italy has 25 universities × 15 faculty lines, so the full hub needs about 0.3 zoom on a small laptop screen. Options: merge small departments into one "Odjeli" line, or show only the top N faculties with a "+5" stub.
- **Faculty colours (Q3b):** should `docs/data-model.md` get an optional `color` (or a `units` palette) so idea2 and idea3 share faculty colours? Not changed here because the doc is shared.
- **Adding a faculty filter from a country hub:** currently you go Split → faculty → country. Should tapping a faculty line name in the country view do the same?
- **Faculty list width on phones:** the always-open list takes about 80 px of a 375 px screen. On phones it could collapse into a dropdown or chip row.
- **Number on university stations:** total agreements (current) or places per year?
- **Mobile orientation:** "readable" horizontal pan vs rotated vertical layout. This needs a test on a real phone.
- Animations run slowly or stall in a background browser tab (normal browser throttling). Check timing with the page in front.

---


Inspiration: [`Idea-videos/UNIST-Erasmus-2-linije-iz-splita.mp4`](../Idea-videos/UNIST-Erasmus-2-linije-iz-splita.mp4)
Related: [data model](../docs/data-model.md) · [technology & integration](../docs/technology-and-integration.md) · [idea 3 (airline map)](../idea3/README.md)

---

## Decision log

- **2026-11-27 — Client decision: Croatian + English from the start, official UNIST fonts and colours.** The prototypes still use Archivo and colours eyeballed from the videos; swap them once UNIST sends font files (web licence) and the brand manual. Q7 below is resolved.
- **2026-11-26 — Data scope: UNIST agreements only.** We have no data on partners' agreements with each other. So the map is always seen from Split, and "re-rooting" means re-centring on a **UNIST faculty** or a **destination country**, not on a foreign university. A foreign university is the end of the line (a terminus with a details card). See §4.3–4.5.

## 1. What the inspiration video shows

| Frame | What happens |
|---|---|
| ![](reference/01-lines-drawing.jpg) | The hub **Split** appears as a big ring on the left. Coloured lines start drawing out of it, bundled together like tracks leaving a main station. |
| ![](reference/02-stations-appearing.jpg) | Each line bends at 45°, runs horizontally, and **stations pop in one by one** along it with a label and a number. |
| ![](reference/03-final-map.jpg) | Final state: 6 lines, ~50 stations, each line named at its end. |

The visual rules in the video:

- **Lines = regions** (Mediteran, Srednja Europa, Zapadna Europa, Sjever i Baltik, Jugoistok i istok, Ostatak svijeta).
- **Stations = countries**, each with a count (e.g. *Italija 53*).
- **Station size** scales with the count (Italija/BiH are big rings, Malta/Albanija small).
- **Station fill** encodes EU vs non-EU: white = EU, orange = outside EU (legend at the bottom).
- Octilinear geometry (only 0° and 45° segments), lines bundled in parallel near the hub and fanning out.
- Calm beige background, dark navy type, wide extended bold headline, small subtitle (*"Regije su linije, države su stanice"*), source line on top, `unist.hr` bottom right.
- Note: the video shows **staff mobility counts 2021–2024**. Our product shows **exchange connections (inter-institutional agreements)** between universities. Same visual language, different data.

## 2. The idea in one paragraph

A schematic subway map with **Split (UNIST) as the central station** and its exchange partners as **stations on coloured lines** (one line per region). When the user taps a station, the camera **travels along the line to that station**, the old network fades away, and **new lines draw out of the tapped station**, showing the connections seen from there:

- tap a **country** → it becomes the hub, and its lines lead to the universities in that country, one line per UNIST faculty that has partners there;
- tap a **UNIST faculty** (Split is a "station complex" of faculties) → that faculty becomes the hub, and you get the same region map, filtered to its agreements;
- tap a **partner university** → the camera arrives at the terminus, and a details card shows which faculties are connected to it and in which fields.

The user can keep changing trains (Split → Italija → Bologna, or Split → FESB → Poljska), always with a breadcrumb back to Split.

## 3. User stories

1. As a student at UNIST, I open the page and immediately see where I can go from Split, grouped by region.
2. As a student, I tap a station and get its details (university name, city, country, fields of study, number of places, study level).
3. As a student of a specific faculty (e.g. FESB), I tap my faculty in the Split station complex and the map re-draws with only my faculty's destinations.
4. As a student who wants to go to Italy, I tap *Italija* and the map re-centres on Italy, showing lines to every Italian partner, grouped by which UNIST faculty holds the agreement.
5. As a user who got lost, I can go back (back button / breadcrumb trail of hubs I visited / "back to Split").
6. As a user looking for something specific, I can search for a university or country and jump straight to it.
7. As a mobile user, I can do all of the above with one thumb (tap, swipe/drag to pan, pinch to zoom).

## 4. Screens and states

### 4.1 Initial state (intro animation)
- Hub ring appears (scale-in), label fades in.
- Lines draw out of the hub one after another (staggered ~120 ms), using stroke-draw animation.
- Stations pop in along each line in order of distance from the hub, numbers count up.
- Line names fade in at the end of each line.
- Total intro: ~3–4 s (the video is ~5 s to full state). Skippable on first tap; skipped completely when `prefers-reduced-motion` is set.

### 4.2 Idle / explore state
- Hover (desktop) on a station: station grows slightly, its line is highlighted, the rest dims to ~30%.
- Hover on a line: whole line highlighted + region name emphasised.
- Pan and zoom allowed (bounded so the map can't be lost off-screen). "Fit" button re-frames everything.

### 4.3 Hub types (what a tap does)
With UNIST-only data, there are three kinds of hub. Each one groups its stations into lines differently:

| Hub | Lines are… | Stations are… | Reached by |
|---|---|---|---|
| **Split / UNIST** (default) | regions (as in the video) | countries (big hub) or universities (see §5.3) | start, breadcrumb "Split" |
| **UNIST faculty** (e.g. FESB) | regions | countries / universities, only this faculty's agreements | tapping a faculty in the Split station complex |
| **Country** (e.g. Italija) | UNIST faculties that have partners there (each faculty gets a fixed colour) | partner universities in that country (a university can sit on several lines, like an interchange station) | tapping a country station |
| *Partner university* | — (terminus, not a hub) | — | tapping a university station → details card |

**Split as a station complex:** the Split hub ring can open into a cluster of small faculty stations (tap/hover on the hub, or a "Fakulteti" toggle). This is the "pick your home faculty" moment.

### 4.4 Tap → details card or re-centre
- **Country or faculty station:** a single tap re-centres the map on it (§4.5). This is the main interaction you described, and it's safe here because the transition is easy to undo (breadcrumb/back).
- **University station:** the camera travels to it and opens a **details card** next to the station (desktop) or a **bottom sheet** (mobile):
  - University name, city, country, EU / non-EU tag
  - Which UNIST faculties hold an agreement with it, and for each one: fields of study (ISCED names), levels, places, duration, validity
  - Link to the partner's website / UNIST's international office page

### 4.5 Re-centre transition (the core interaction)
Sequence when the user picks a new hub `B` while the current hub is `A`:

1. **Focus** (≈300 ms): everything except the path `A → B` (the line connecting them) dims and the other lines start retracting / fading.
2. **Travel** (≈700–900 ms): camera pans and zooms along the line from `A` to `B` (a "train ride"). Optionally a small train dot moves along the line ahead of the camera.
3. **Transform** (≈300 ms): station `B` grows into a hub ring; `A` shrinks into a normal station.
4. **Draw** (≈1–1.5 s): `B`'s lines draw out with the same staggered animation as the intro. When `B` is a country, a small "← Split" stub stays on the left, so it's always clear the connections run back home.
5. **Settle**: camera fits the new network; breadcrumb updates (`Split › Italija`).

Total ≈2.5–3 s, interruptible (a new tap cancels the running transition and starts the next one from the current state).

### 4.6 Back / breadcrumb
- Breadcrumb at the top: `Split › FESB › Poljska`. Tapping a crumb re-centres back to that hub (same transition, reversed direction).
- Browser back button works too (state stored in the URL hash, e.g. `#hub=country:IT` or `#hub=fesb&country=PL`), so the view is shareable as a link.
- A faculty selection stays active as a filter while you browse countries (`Split › FESB › Poljska` shows only FESB's Polish partners).

### 4.7 Search
- Search field (top): type a university, city, country or faculty → suggestions → a country/faculty re-centres on it; a university travels to its station and opens its card.

### 4.8 Empty / edge states
- Hub with very few partners (a country with 1–3 universities, a small faculty): one or two short lines, map zoomed in, no awkward empty space.
- Hub with a huge number of partners (UNIST overall, possibly 300+): see §5.3, level of detail.
- Faculty + country combination with no partners (`FESB › Island`): the station isn't shown in the first place; if reached via a link, show "No FESB partners in Iceland" plus a way back.
- Loading / data error: skeleton hub ring + message, never a blank box.

## 5. Layout logic (how the map is generated)

The map must be **generated automatically** for any hub, because hand-drawing a layout per university won't scale. The video layout is regular enough to compute:

### 5.1 Basic algorithm ("fan layout")
1. Group the hub's partners by **region** → one line per region, in a fixed order (so colours and positions are stable between hubs). Regions with no partners are skipped.
2. Within a line, order stations by a stable rule — by count (descending) like the video, or roughly by geography (west → east). Recommendation: **by count**, so the important ones are near the hub.
3. Hub sits on the left-centre. Lines leave the hub bundled in parallel (fixed gap, e.g. 6 px), split at 45° up or down, then run horizontally, each on its own row. Rows are evenly spaced; upper half and lower half of the lines are distributed around the hub's row, like the video (3 lines up, 3 down).
4. Stations are evenly spaced along the horizontal part. If a line has more stations than fit, the line **wraps** (continues on the next row with a U-turn or a 45° kink) or the spacing tightens down to a minimum and labels rotate to 45° (exactly like the video's diagonal labels).
5. Station radius = `minR + (maxR − minR) * sqrt(count / maxCount)` (area-proportional).
6. Labels sit above the station at −35°/−45° rotation, number in the line colour after the name.
7. Line name is placed at the end of the line, under it (like the video).

### 5.2 Orientation and responsiveness
- **Landscape/desktop:** hub on the left, lines run right (like the video).
- **Portrait/mobile:** same layout, but the map is pannable horizontally, *or* rotated 90° (hub at top, lines run down). Recommendation: try **rotate to vertical on narrow screens** first, it reads better on phones; decide after a prototype.

### 5.3 Level of detail (important — decided with the real data)
The video has ~50 stations as **countries**. If stations are **universities**, a big hub like UNIST may have hundreds of partners and the lines become unreadable. Options:

- **A. Countries as stations, universities one level down** (recommended): the hub view shows countries (exactly like the video). Tapping a country re-centres on it (country hub, §4.3), and its universities appear as stations. Tapping a university opens its details card. This fits naturally with the UNIST-only data.
- **B. Universities as stations, grouped by country:** stations are universities; consecutive stations of the same country get a shared bracket/label. Works up to ~80–100 stations.
- **C. Adaptive:** choose A or B automatically depending on the number of partners of the current hub.

Recommendation: **C, built as A first**. Small hubs (a partner university with 5 links) show universities directly; big hubs (UNIST) show countries with branches.

## 6. Visual design

Taken from the video, to be confirmed against UNIST brand guidelines (colour values below are eyeballed from the video, not exact):

| Token | Value (approx.) | Use |
|---|---|---|
| `--bg` | `#E8E4DA` warm beige | background |
| `--ink` | `#14213D` dark navy | hub ring, titles, labels |
| `--line-mediteran` | `#0B5FAA` dark blue | |
| `--line-srednja` | `#4F86BF` mid blue | |
| `--line-zapadna` | `#A9CBE6` light blue | |
| `--line-sjever` | `#3FB27F` green | |
| `--line-jugoistok` | `#C8B99A` tan | |
| `--line-svijet` | `#F06FA8` pink | |
| `--non-eu` | `#F05A28` orange | station fill outside the EU |
| `--count` | `#1F6FB5` blue | numbers next to labels |

- Typography: headline in a wide/extended bold grotesque (similar to the video), labels in a clean grotesque. Use UNIST's own web fonts if the license allows embedding (the existing site loads `/css/fonts.css`).
- Line width ~5 px at 100% zoom; station stroke 2.5 px; hub ring stroke ~6 px.
- Dark mode: optional, later.

## 7. Accessibility

- Every station is a focusable element (`tabindex`, `role="button"`, `aria-label="Università di Bologna, Italija, 3 sporazuma"`). Arrow keys move along a line, Tab jumps between lines, Enter activates (re-centre on a country/faculty, details card for a university), Escape / Backspace goes one step back in the breadcrumb.
- A **"list view" toggle** shows the same data as a plain accessible list grouped by region (also good for SEO and for people who just want to read).
- Respect `prefers-reduced-motion`: no camera travel, instant swaps with a short cross-fade.
- Colour is never the only signal: EU/non-EU also in the label/tooltip; lines also have names.
- Contrast check on labels against beige background (the light-blue and tan lines need darker label text).

## 8. Mock data (until real data arrives)

See [data model](../docs/data-model.md) for the exact JSON. The mock set should be designed to stress the layout:

- **Home university:** Sveučilište u Splitu (`HR SPLIT01`) with its real constituent units as children: 11 faculties (Ekonomski, FESB, FGAG, Filozofski, Kemijsko-tehnološki, Katolički bogoslovni, Kineziološki, Medicinski, Pomorski, Pravni, PMF), the Arts Academy (UMAS) and the university departments.
- **~120 partner universities** in **~40 countries**, across all 6 regions, with realistic names and coordinates.
- Uneven distribution: Italy/Spain/Poland heavy (10+ unis each), several countries with exactly 1.
- **~250 agreements**, every one between a UNIST unit (or UNIST as a whole) and a partner, with mixed fields of study, levels and place counts. Faculties have very different sizes (FESB/Ekonomski many partners, small departments 2–3).
- Some partners connected to **several faculties** (they become interchange stations in the country view).
- Edge cases: a university with 1 connection, a country with 25 universities, a very long name (*"Rheinische Friedrich-Wilhelms-Universität Bonn"*), non-Latin names / diacritics, a faculty with no partners in a whole region.

The same mock file is used by idea 3.

## 9. Out of scope for the first prototype

- Real data import, CMS integration, multilingual switching (structure for HR/EN prepared, only HR filled).
- Filters by field of study / level (planned for v2, shared with idea 3).
- Year-over-year animation.

## 10. Open questions

| # | Question | Recommendation |
|---|---|---|
| ~~Q1~~ | ~~Does a tap re-root immediately, or open details first?~~ | **Resolved:** countries/faculties re-centre on tap; universities open a details card (§4.4). |
| ~~Q2~~ | ~~What data do we have for other universities?~~ | **Resolved:** UNIST only. Foreign universities are termini, not hubs. |
| ~~Q3~~ | ~~Should UNIST faculties be separate nodes?~~ | **Resolved:** yes, Split is a station complex of faculties and each one can be a hub. Need to confirm the real data says which unit signed each agreement. |
| Q3b | In the country view, lines = UNIST faculties. Each faculty then needs its own colour, separate from the region colours. Is that OK visually, or should lines in the country view be fields of study instead? | Faculties: that's what a student acts on ("can *my* faculty send me there?"). |
| Q4 | Stations = countries or universities at the top level? | Adaptive (§5.3), countries first for big hubs. |
| Q5 | Station number = number of agreements, partner universities, or available places? | Number of partner universities per country at hub level; places in the details card. |
| Q6 | Regions: keep the video's 6 regions or use official Erasmus+ programme/partner country groups? | Keep the video's 6 (they read well); store region as data so it's changeable. |
| ~~Q7~~ | ~~Language: Croatian only, or HR + EN?~~ | **Resolved 2026-11-27:** HR + EN from the start (client). |
