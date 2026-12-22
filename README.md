# Arkaprava Jana, portfolio

A portfolio you ride through. Scrolling moves a cyclist around a small planet that starts as a bare moon and grows with each project. Every project also has a plain page, so nothing depends on the 3D.

## Run it

```sh
npm install
npm run dev      # http://localhost:4321/portfolio/
npm run build    # static site in dist/
```

Needs Node 22.12 or newer.

## How it works

- `src/ride/track.ts`: everything in the ride is a function of one number, `p`, from 0 to 1. This file holds the road, the planet's size and the jump.
- `src/ride/index.ts`: camera shots and the scene. `sky.ts`: the colour script. `terrain.ts`, `vegetation.ts`, `landmarks.ts`, `pocket.ts`, `rider.ts`, `dust.ts`: the world. `surface.ts`: the photographed materials they share. Buildings are built in code; the rider, bicycle and plants are models in `public/ride/`, prepared in Blender.
- `src/ride/page.ts`: connects page scrolling to `p`, lowers the resolution on slow machines, and handles Play and Motion off.
- `src/data/projects.ts`: all project text.
- `npm run stills`: re-renders the images used when motion is off. Run it after changing the ride, with `npm run preview` open and Chrome installed.

Models, photos and type are credited in [CREDITS.md](CREDITS.md).
