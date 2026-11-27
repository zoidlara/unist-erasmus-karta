# Technology & integration research

Goal: pick a stack that is quick to prototype with now (plain web pages, mock data) and can later be dropped into an **existing website** as one self-contained piece, without rewriting.

Status: **research / recommendation**, nothing built yet.

---

## 1. TL;DR

| Decision | Recommendation |
|---|---|
| Build tool | **Vite + TypeScript** |
| Drawing | **SVG + D3 modules** (`d3-selection`, `d3-transition`, `d3-zoom`, `d3-shape`, `d3-geo`) |
| UI (panels, lists, search, breadcrumb) | **Svelte 5**, compiled to a Web Component |
| Map shapes (idea 3) | **Natural Earth** country outlines as **TopoJSON**, pre-clipped and simplified with mapshaper. No tile server, no API key. |
| Delivery to the existing site | **One Web Component**: `<erasmus-map>` + one JS file + one JSON data file. iframe as fallback. |
| Data | One static JSON file built from the international office's export (see [data model](data-model.md)). |
| While developing | Plain Vite dev server, one HTML page per idea, shared code. |

## 2. The existing website (what we found)

> Assumption: the host site is **unist.hr** (the videos are branded `unist.hr`). Confirm this, and whether it's the main portal or a faculty / international office site.

What a quick look at `https://unist.hr` shows (26 Nov 2026):

- **Apache** web server, server-rendered pages, **custom CMS** built by the Croatian agency **Globaldizajn d.o.o.** (named in the page's `author` meta tag). Not WordPress / Drupal / Joomla.
- Front-end: **Bootstrap**, **jQuery 3.7**, plus Swiper, AOS, DataTables, lightGallery, flatpickr. Global stylesheets `style.css` / `responsive.css`.
- Own cookie-consent script (`gd-cookie.js`), Google Analytics 4 (`gtag`), reCAPTCHA.
- **No Content-Security-Policy header** at the moment, so loading an extra script would not be blocked by the browser. `X-Frame-Options: SAMEORIGIN` (only matters for framing unist.hr itself, not for us).
- Some assets come from `marjan.unist.hr`, a separate IIS/ASP.NET system (looks like a DNN-style portal).

What this means:

1. We can't count on a plugin ecosystem (no WordPress plugin, no Drupal module). The integration has to be **CMS-agnostic**: plain HTML + JS that works anywhere.
2. The page already carries a lot of global CSS (Bootstrap + site styles). Our widget must be **style-isolated** in both directions (their CSS must not break ours, ours must not leak out) → **Shadow DOM**.
3. The page already loads jQuery etc. We must **not depend on or clash with** whatever the page has. Bundle our own dependencies and don't touch globals.
4. Someone at Globaldizajn (or the UNIST web admin) will most likely have to place the files and the snippet. Our hand-off must be short and copy-paste simple.

## 3. Integration options

| | A. Web Component (recommended) | B. iframe | C. Native CMS module |
|---|---|---|---|
| What the site adds | `<erasmus-map ...></erasmus-map>` + `<script type="module" src=".../erasmus-map.js">` | `<iframe src="https://.../erasmus-map/">` | Agency rebuilds it inside their CMS |
| Feels part of the page | ✅ yes, inherits width, scrolls naturally | ⚠️ fixed-height box; needs a resize script; scroll-in-scroll on mobile | ✅ |
| Style isolation | ✅ Shadow DOM | ✅ total | ❌ manual |
| Can talk to the page (GA4 events, deep links) | ✅ DOM events | ⚠️ via `postMessage` | ✅ |
| SEO | ⚠️ content rendered by JS (mitigate with a fallback list, see §7) | ❌ content belongs to another URL | ✅ |
| Needs from the CMS | Ability to insert raw HTML/`<script>` in a page (or a template slot), and somewhere to host 2–3 static files | Just an iframe (most editors allow it) | Agency work + budget |
| Who updates it | We ship a new JS/JSON | We redeploy our page | Agency |

**Recommendation: A**, with **B as the fallback** if the CMS editor strips `<script>` tags and the agency won't add a template slot. Because the iframe version is just "the same Web Component on a standalone page", supporting B costs almost nothing.

### What the embed would look like

```html
<!-- inside a unist.hr page -->
<erasmus-map
  view="subway"                       <!-- "subway" (idea 2) | "flights" (idea 3) -->
  src="/erasmus/erasmus-data.json"
  origin="HR SPLIT01"
  lang="hr"
  style="height: 80vh">
  <!-- fallback content shown before JS loads / without JS (good for SEO) -->
  <a href="/erasmus/popis-partnera">Popis partnerskih sveučilišta</a>
</erasmus-map>
<script type="module" src="/erasmus/erasmus-map.js"></script>
```

Public API (draft):
- **Attributes:** `view`, `src`, `origin`, `lang`, `theme`, `controls` (show/hide view toggle).
- **Events** (bubble out of the component): `erasmus:origin-change`, `erasmus:select`, `erasmus:view-change` → the page can forward these to GA4 with one line of its own code.
- **Methods:** `el.setOrigin(id)`, `el.setView('flights')`.

### Hosting the files

| Option | Pros | Cons |
|---|---|---|
| **On unist.hr itself** (e.g. `/erasmus/`) | Same origin, no CORS, fast, under UNIST control | Each update needs the admin/agency to upload files |
| **Separate static host** (e.g. a subdomain like `erasmus.unist.hr`, or Netlify / Cloudflare Pages / GitHub Pages) | We can update without the agency | Data JSON needs a CORS header; one more domain; check with UNIST IT about third-party hosting |

Recommendation: decide with the UNIST web admin. Technically both work; the built files are identical.

## 4. Why this stack

### Rendering: SVG + D3

- Both ideas are **vector diagrams with a few hundred elements** (stations, lines, arcs, city dots). SVG handles that easily, and every element is a real DOM node we can **focus, label for screen readers, hover, and style with CSS variables**.
- D3 is the standard toolkit for exactly these pieces: `d3-shape` for line/arc paths, `d3-transition` for the drawing animations and camera moves, `d3-zoom` for pan/zoom/pinch, `d3-geo` for map projections and great-circle arcs. We import only the modules we use (tree-shaken), not the whole library.
- If the world version (idea 3 later) ever has thousands of arcs, the arc layer alone can switch to **Canvas** while UI stays SVG/HTML. Not needed for Europe.

Alternatives considered:
- **MapLibre GL / Leaflet + map tiles**: right choice for a "real" zoomable map with streets. We don't need streets, and tiles mean a tile provider (cost, API keys, cookie/privacy questions) and a look that's hard to make match the flat poster style of the videos. Keep as an option if we later want photographic/terrain detail.
- **deck.gl ArcLayer**: beautiful for thousands of arcs (WebGL), but heavy (~hundreds of KB) and overkill for hundreds.
- **Hand-written SVG without D3**: possible, but we'd rewrite zoom, transitions and projections ourselves.
- **Ready-made subway map libraries**: exist (e.g. for drawing transit maps), but they expect hand-placed coordinates. Our layout must be generated for any hub on the fly, so a small custom layout function (see idea 2 §5) is simpler and fully under control.

### UI: Svelte 5 → Web Component

- The non-map UI (side panel, university list with checkboxes, search with suggestions, breadcrumb, details card, filters) is stateful UI that is tedious in plain JS. A small framework helps.
- **Svelte compiles to plain JS with a tiny runtime** and can output a **custom element directly** (`customElement` compile option), which is exactly the final delivery format. The same components run as a normal app during prototyping.
- Alternatives: **Preact** (also small, needs a wrapper for custom elements), **Lit** (made for Web Components, but less pleasant for app-like UI), **vanilla TS** (fine for idea 2 alone, gets messy with idea 3's panel and filters).

### Animation

- D3 transitions + CSS transitions cover: line drawing (`stroke-dashoffset`), station pop-in, camera fly (zoom transform interpolation, `d3.interpolateZoom` gives the classic "zoom out, pan, zoom in" flight), arc drawing.
- **GSAP** (now free) is an option if we want timeline-style choreography; add only if D3 gets awkward.
- All motion goes through one helper that respects `prefers-reduced-motion`.

### Map data (idea 3)

- **Natural Earth** (public domain) country shapes, converted to **TopoJSON** (shared borders → small files).
- Pre-process once with **mapshaper**: clip to Europe (+ margin) for phase 1, simplify, keep the 1:50m detail level so the Croatian coast and islands still look right. Target ≈ 100–200 KB.
- Projection: a world projection (Equal Earth / Natural Earth) zoomed to Europe, so going global later is just a zoom limit change (see idea 3 §6).

## 5. Project setup during development

```
ERASMUS/
├── Idea-videos/                    inspiration
├── docs/                           this file, data model
├── idea2/  README.md               docs → later index.html (prototype page)
├── idea3/  README.md               docs → later index.html (prototype page)
├── data/
│   ├── mock/erasmus-mock.json      generated mock data
│   ├── geo/europe-50m.topo.json    pre-processed map shapes
│   └── scripts/                    mock generator, real-data import, geocoding
├── src/
│   ├── core/                       data loading, graph, derived views, i18n, theme tokens
│   ├── subway/                     idea 2: layout algorithm + renderer
│   ├── flights/                    idea 3: projection, arcs, cities
│   ├── ui/                         Svelte components (panel, search, card, breadcrumb)
│   └── widget/erasmus-map.ts       the <erasmus-map> custom element (later)
├── index.html                      dev landing page linking to idea2 / idea3
├── package.json, vite.config.ts
```

- `npm run dev` → Vite dev server with hot reload; `idea2/index.html` and `idea3/index.html` are plain pages using the same `src/` code.
- `npm run build:widget` (later) → `dist/erasmus-map.js` (single ES module, CSS inlined into the Shadow DOM) + data files.
- Shareable previews for the team/client: deploy the dev pages to a static host on each push.

## 6. Porting to the existing site (later phases)

1. **Prototype** ideas 2 and 3 as plain pages with mock data. Decide on the interactions.
2. **Real data**: write the import script for the international office's export → JSON. Geocode, validate (schema check on every build so bad data fails loudly).
3. **Widget build**: wrap the views in `<erasmus-map>`, Shadow DOM, attributes/events API, fallback content.
4. **Integration test page**: a local page that loads unist.hr's real CSS/JS stack (Bootstrap, jQuery, their `style.css`) around our component, to catch conflicts (font sizes, `box-sizing`, z-index of their sticky header, cookie bar overlapping our bottom sheet, etc.) before touching the live site.
5. **Hand-off**: the files, a copy-paste snippet, a one-page guide for the web admin, and a process for updating the data each academic year.

## 7. Cross-cutting requirements

- **Performance budget:** JS ≤ ~150 KB gzipped (D3 subset + Svelte + our code), data ≤ ~70 KB gzipped, map shapes ≤ ~150 KB gzipped. Lazy-load the map shapes only when the flights view is opened. Start rendering only when the component scrolls into view (`IntersectionObserver`), so it never slows the host page.
- **Privacy:** no cookies, no third-party requests (self-host fonts, no map tiles), so the existing cookie consent isn't affected. Analytics only via events the host page chooses to forward.
- **Accessibility:** WCAG 2.1 AA; keyboard navigation and screen-reader labels on all stations/cities; list view as an equivalent; reduced motion.
- **SEO:** the custom element's light-DOM children are shown until JS loads; the CMS page can also contain a plain partner list (or a link to one) that search engines index.
- **i18n:** HR + EN strings in a dictionary; `lang` attribute picks one.
- **Browsers:** current Chrome/Edge/Firefox/Safari, iOS Safari 15+, Android Chrome. Touch gestures tested on real phones.
- **Testing:** unit tests for the layout and data derivations (Vitest), a couple of Playwright smoke tests (loads, tap re-roots, panel filters).

## 8. Questions for the web admin / Globaldizajn

1. Can an editor insert raw HTML including `<script type="module">` into a page? If not, can they add a template / "custom code" block for one page?
2. Where can we place static files (`/erasmus/...` on unist.hr, or should we host them elsewhere)?
3. Any plans to add a Content-Security-Policy? (Would need to allow our script/data origin if hosted elsewhere.)
4. Which page(s) will host it, and how wide is the content area there (full-width section or a text column)?
5. Brand fonts used on the site — can we self-host the same font files inside the component?
6. Should widget interactions be tracked in their GA4 property?
