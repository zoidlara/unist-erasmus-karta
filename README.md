# UNIST Erasmus+ karta

Prijedlog interaktivne vizualizacije Erasmus+ veza Sveučilišta u Splitu za ugradnju na unist.hr: dva radna prototipa i animirani primjeri od kojih su nastali.

**Prezentacija:** https://zoidlara.github.io/unist-erasmus-karta/

> Prototipovi koriste **izmišljene (demo) podatke**: sveučilišta i gradovi su stvarni, sporazumi i brojke mobilnosti nisu. Pismo (Archivo) i boje su privremeni; prema dogovoru s klijentom konačna verzija koristi službene fontove i boje UNIST-a, na hrvatskom i engleskom.

## Sadržaj

| Mapa | Što je |
|---|---|
| [`idea2/`](idea2/README.md) | **Linije iz Splita**: shematska karta podzemne; regije su linije, države stanice. Dvije stranice: sporazumi (`index.html`) i mobilnost po godinama 2021–2024 (`godine.html`). |
| [`idea3/`](idea3/README.md) | **Letovi iz Splita**: geografska karta ruta u stilu zrakoplovne kompanije, s fakultetima kao filterom. |
| [`docs/`](docs/) | Zajednički model podataka i tehnologija / ugradnja na postojeću stranicu. |
| [`Idea-videos/`](Idea-videos/) | Dvije izvorne animacije (Kamo putuje UNIST, Linije iz Splita). |
| [`PROJECT.md`](PROJECT.md) | Kratki pregled ideja (engleski). |
| grana `gh-pages` | Gotova prezentacija koju poslužuje GitHub Pages. |

## Pokretanje

Potreban je Node.js (20.19+ ili 22.12+).

```bash
cd idea2 && npm install && npm run dev   # http://localhost:5173  (godine: /godine.html)
cd idea3 && npm install && npm run dev   # http://localhost:5174
```

Demo podaci se ponovno generiraju s `npm run mock` u svakoj mapi (isti seed daje istu datoteku).

## Tehnologija

Vite + TypeScript, SVG + D3 moduli, Svelte 5. Planirana isporuka je jedan Web Component (`<erasmus-map>`) s jednom JS datotekom i jednom datotekom podataka, bez kolačića i vanjskih servisa.
