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
- `src/ride/work.ts` and what it imports (`strands.ts`, `cloth.ts`): long sums such as hair and weave, done by a worker through `aside.ts` so that the page never waits for them.
- `prepare`, `reach` and `draw(..., patient)` in `index.ts`: scenes are built, compiled and drawn once in small steps before they are needed. What is not ready is left out of the picture for a moment instead of holding it up.
- `src/data/projects.ts`: all project text.
- `npm run stills`: re-renders the images used when motion is off. Run it after changing the ride, with `npm run preview` open and Chrome installed.
- `node scripts/first-picture.mjs`: makes the picture shown until the ride is live (`public/ride/first*.webp`).
- `npm run pictures`: makes the pictures of the inner pages again (`public/places/`) from the same source as the ride. Run it after changing the character, the scenes or the light; it needs Chrome and takes about four minutes. Add names to make only some: `npm run pictures -- road rider`. The long road on those pages and the places on it are listed in `src/data/road.ts`.
- `/#at=0.75` opens the ride at that moment. The inner pages use it to lead back.

Models, photos and type are credited in [CREDITS.md](CREDITS.md).
