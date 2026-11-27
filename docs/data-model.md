# Shared data model

One dataset feeds both views (idea 2 subway map, idea 3 airline map). The visual layer never talks to the raw source (Excel, CSV, EWP...) directly; an import script turns the source into this JSON.

Status: **proposal**, used for the mock data first.

**Scope (decided 2026-11-26): UNIST agreements only.** Every agreement has a UNIST institution (UNIST itself or one of its units) on side `a` and a partner on side `b`. The model stays generic (any institution can technically be on either side), which costs nothing and keeps the door open if more data ever arrives. The views assume UNIST is always the origin.

## Entities

```
Region 1 ──< Country 1 ──< Institution >── Agreement ──< Institution
                               │ parentId (faculty → university)
                               └── city + lat/lon (city is derived, not stored separately)
```

### Region
Groups countries into subway lines (idea 2) and arc colours (idea 3).

| field | type | example |
|---|---|---|
| `id` | string | `"mediteran"` |
| `name` | `{hr, en}` | `{"hr": "Mediteran", "en": "Mediterranean"}` |
| `color` | hex | `"#0B5FAA"` |
| `order` | int | `1` (stable line order) |

### Country

| field | type | example |
|---|---|---|
| `code` | ISO 3166-1 alpha-2 | `"IT"` |
| `name` | `{hr, en}` | `{"hr": "Italija", "en": "Italy"}` |
| `region` | Region id | `"mediteran"` |
| `eu` | bool | `true` (white vs orange station) |

### Institution
A university **or** a sub-unit (faculty/department). Sub-units point to their parent.

| field | type | example | notes |
|---|---|---|---|
| `id` | string | `"I BOLOGNA01"` | **Erasmus code** where it exists (official, unique, appears on every agreement). Fallback: our own slug. |
| `parentId` | id \| null | `"HR SPLIT01"` | for faculties (FESB → UNIST) |
| `name` | `{hr?, en, local?}` | `{"en": "University of Bologna", "local": "Università di Bologna"}` | |
| `short` | string | `"UNIBO"` | label on tight layouts |
| `city` | `{hr?, en}` | `{"hr": "Bologna", "en": "Bologna"}` | grouping key for idea 3 = `city.en + country` |
| `country` | ISO code | `"IT"` | |
| `lat`, `lon` | number | `44.4939`, `11.3426` | geocoded at import time |
| `url` | string? | | |
| `ror` | string? | `"https://ror.org/01111rn36"` | optional, helps geocoding & dedup |

### Agreement
An inter-institutional agreement (IIA) between two institutions. By convention `a` is the UNIST side (`HR SPLIT01` or one of its units) and `b` is the partner. If the real data only says "UNIST" without the unit, `a` is `HR SPLIT01` and the UI shows it as "Sveučilište (zajednički)".

| field | type | example |
|---|---|---|
| `id` | string | `"a-0001"` |
| `a`, `b` | Institution ids | `"HR SPLIT01"` (or a faculty id), `"I BOLOGNA01"` |
| `fields` | ISCED-F 2013 codes | `["0714", "0613"]` |
| `levels` | `("BA"\|"MA"\|"PhD")[]` | `["BA", "MA"]` |
| `types` | `("study"\|"traineeship"\|"staff-teaching"\|"staff-training")[]` | `["study"]` |
| `places` | int? | `2` (students per year) |
| `months` | int? | `5` |
| `validFrom`, `validTo` | academic year | `"2021/22"`, `"2027/28"` |

Optional later: `mobilities` — actual numbers of people who went (like the staff-mobility counts in the inspiration videos).

## File shape

```json
{
  "meta": { "version": 1, "generated": "2026-11-26", "source": "mock", "homeId": "HR SPLIT01" },
  "regions":      [ { "id": "mediteran", "name": {"hr": "Mediteran", "en": "Mediterranean"}, "color": "#0B5FAA", "order": 1 } ],
  "countries":    [ { "code": "IT", "name": {"hr": "Italija", "en": "Italy"}, "region": "mediteran", "eu": true } ],
  "institutions": [ { "id": "I BOLOGNA01", "parentId": null, "name": {"en": "University of Bologna"}, "city": {"en": "Bologna"}, "country": "IT", "lat": 44.4939, "lon": 11.3426 } ],
  "agreements":   [ { "id": "a-0001", "a": "HR SPLIT01", "b": "I BOLOGNA01", "fields": ["0714"], "levels": ["BA","MA"], "types": ["study"], "places": 2, "validFrom": "2021/22", "validTo": "2027/28" } ]
}
```

Size check: 500 institutions + 2,000 agreements ≈ 300–400 KB raw, ≈ 50–70 KB gzipped. Fine as one static file; split per home university only if it grows far beyond that.

## Derived structures (computed in the browser at load)

- **Adjacency map** `institutionId → Set<agreement>`; UNIST also "owns" its units' agreements (rolled up).
- **Subway views (idea 2):**
  - UNIST / unit hub → partners grouped by `country.region` → by country → institutions, with counts.
  - Country hub → partners in that country grouped by the UNIST unit holding the agreement (one line per unit).
- **Route map (idea 3):** partners grouped by city; one Split → city edge per city, with counts and the list of underlying agreements; per-unit counts for the right-hand list.

## Where real data might come from (to confirm with the international office)

1. **Export from UNIST's international relations office** (most likely an Excel list of IIAs: partner name, Erasmus code, country, subject area/ISCED, level, places, duration). The import script will be written against that file.
2. **Erasmus Without Paper (EWP)** — the EU network through which IIAs are now exchanged digitally. UNIST's system (or the provider it uses) may be able to export IIAs in a structured form. Longer-term option for automatic updates.
3. **Geocoding**: the ROR registry (ror.org) has city + coordinates for most universities; anything missing is geocoded once by city name and checked by hand. Coordinates are stored in the JSON, never looked up live.

Things to ask for when we request real data: Erasmus codes of partners, ISCED codes, levels, places, duration, validity years, and above all **which UNIST unit (faculty/academy/department) holds each agreement**. Both the faculty hubs in idea 2 and the right-hand list in idea 3 depend on that.

## Mock data plan

Generated by a small script (seeded random, so it's reproducible) from a hand-made list of real universities with real coordinates. Targets and edge cases are listed in [idea 2 §8](../idea2/README.md#8-mock-data-until-real-data-arrives) and [idea 3 §9](../idea3/README.md#9-mock-data). It is clearly marked `"source": "mock"` and the UI shows a small "demo data" badge while it's in use.
