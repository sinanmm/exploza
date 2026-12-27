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
| WhatsApp number, the two email addresses enquiries go to, phase dates and goods | `src/config.ts` |
| Email addresses shown on the page | `index.html` (enquiry section) |
| Phone number shown on the page | `index.html` (header, phone menu with its WhatsApp link, and enquiry section) |
| Colours and layout | `src/style.css` |
| Logo (traced from the supplied PSD) | `src/art/logo.ts` |
| Film clips and stills | `public/media/` |

The Chinese font file holds only the characters used on the page. If the Chinese text changes, make a new subset of Noto Sans SC and replace `src/noto-sc-subset.woff2`.

## The opening

The page starts at a cabin window with its shade down. The shade lifts by itself; scrolling then draws the logo on the glass, goes out through the window and arrives at the skyline. The timing is in `src/scenes/arrive.ts`, and its length is `--run` in `src/style.css`. A link to a section, such as `#days`, goes straight there. Add `?flat` to the address to see the site without 3D, or `?3d` to insist on it.

### On phones

- **Live 3D or films.** The first few pictures are timed while the shade is still down. A phone that can draw them smoothly gets the live 3D, at a sharpness that suits it. Any other phone plays short films of the same views (`film-seat`, `film-hero` and `film-flight` in `public/media`), so every phone sees the scenes move. A phone also changes to the films if the 3D slows down later, fails to load or comes out wrong.
- **Animations turned off.** A phone set to reduce or remove animations starts at the skyline, and one set to save data shows still pictures. Both get a "Play the animations" button, and the choice is remembered.
- **If the page's script cannot start**, the window is taken away after a moment and the rest of the page shows as normal.
- **Finding out what a phone does:** add `?check` to the address. It lists on screen what is shown and why; nothing is sent anywhere. `?film` insists on the films.
- Upright screens have their own stills: `seat-p`, `hero-p` and `rooms-p` in `public/media`. `hero-p` has extra water below, because the skyline is raised to keep the aircraft clear of the search card. The films are framed the same way. They are recordings of the 3D, so record them again if the aircraft or the city changes. Phones held sideways keep the still pictures when they have no live 3D.
- Sizes in the opening use `svh` and `lvh`, so the address bar sliding away moves nothing.

## The 3D world

One scene in `src/world/`, drawn live and moved between the sections of the page.

| Technique | File |
| --- | --- |
| Hydraulic erosion | `scripts/bake-terrain.mjs` (`npm run bake` rebuilds `public/world/height.bin`) |
| Geometry clipmaps, texture splatting | `terrain.ts` |
| Rayleigh scattering, image-based lighting | `sky.ts` |
| Volumetric clouds | `clouds.ts` |
| Crepuscular rays | `engine.ts` |
| Wave function collapse city plan | `wfc.ts` |
| Interior-mapped windows | `city.ts` |
| Wingtip vortices, vapour cone, shock diamonds | `plane.ts` |

On a computer without a graphics chip, or with one too slow for the scene, the page shows stills in place of the 3D views, the cabin window included. With reduced motion switched on, the opening and the flight are skipped.

## Credits

Film clips from [Coverr](https://coverr.co). Fonts: Figtree and Noto Sans SC (SIL Open Font License).
