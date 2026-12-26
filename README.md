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
| Phone number shown on the page | `index.html` (header and enquiry section) |
| Colours and layout | `src/style.css` |
| Logo (traced from the supplied PSD) | `src/art/logo.ts` |
| Film clips and stills | `public/media/` |

The Chinese font file holds only the characters used on the page. If the Chinese text changes, make a new subset of Noto Sans SC and replace `src/noto-sc-subset.woff2`.

## The opening

The page starts at a cabin window with its shade down. The shade lifts by itself; scrolling then draws the logo on the glass, goes out through the window and arrives at the skyline. The timing is in `src/scenes/arrive.ts`, and its length is `--run` in `src/style.css`. A link to a section, such as `#days`, goes straight there. Add `?flat` to the address to see the site without 3D, or `?3d` to insist on it.

The window is a Blender model. To rebuild it (needs Python with `bpy` and Pillow):

```bash
python scripts/render-cabin.py cabin 2700 32 open closed shade
python scripts/cut-cabin.py cabin public/media
```

## The 3D world

One scene in `src/world/`, drawn live and moved between the sections of the page.

| Technique | File |
| --- | --- |
| Hydraulic erosion | `scripts/bake-terrain.mjs` (`npm run bake` rebuilds `public/world/height.png`) |
| Geometry clipmaps, texture splatting | `terrain.ts` |
| Rayleigh scattering, image-based lighting | `sky.ts` |
| Volumetric clouds | `clouds.ts` |
| Crepuscular rays | `engine.ts` |
| Wave function collapse city plan | `wfc.ts` |
| Interior-mapped windows | `city.ts` |
| Wingtip vortices, vapour cone, shock diamonds | `plane.ts` |

Without a graphics chip, or on one too slow for the scene, the page shows stills in place of the 3D views, the cabin window included. With reduced motion switched on, the opening and the flight are skipped.

## Credits

Film clips from [Coverr](https://coverr.co). Fonts: Figtree and Noto Sans SC (SIL Open Font License).
