# Exploza Travels: Canton Fair 2027

The website for Exploza's six-day business tour to the Canton Fair, spring 2027.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is plain static files and works from any folder or host.

## Change the content

| What | Where |
| --- | --- |
| Text, itinerary, what is included | `index.html` |
| WhatsApp number, email, phase dates and goods | `src/config.ts` |
| Colours and layout | `src/style.css` |
| Logo (traced from the supplied PSD) | `src/art/logo.ts` |
| Film clips and stills | `public/media/` |

The Chinese font file holds only the characters used on the page. If the Chinese text changes, make a new subset of Noto Sans SC and replace `src/noto-sc-subset.woff2`.

The opening plays once per visitor. Add `?intro` to the address to see it again, or `?flat` to see the site without 3D.

## The 3D world

One scene in `src/world/`, drawn live and moved between the sections of the page.

| Technique | File |
| --- | --- |
| Hydraulic erosion | `scripts/bake-terrain.mjs` (`npm run bake` rebuilds `public/world/height.png`) |
| Geometry clipmaps, texture splatting | `terrain.ts` |
| Rayleigh scattering, image-based lighting | `sky.ts` |
| Crepuscular rays | `engine.ts` |
| Wave function collapse city plan | `wfc.ts` |
| Interior-mapped windows | `city.ts` |
| Wingtip vortices, vapour cone, shock diamonds | `plane.ts` |

Without WebGL the page shows stills in place of the 3D views. With reduced motion switched on, the opening and the flight are skipped.

## Credits

Film clips from [Coverr](https://coverr.co). Fonts: Figtree and Noto Sans SC (SIL Open Font License).
