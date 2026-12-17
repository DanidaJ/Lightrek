# Old Light: turn the prototype into a polished product

You are a senior creative developer with strong three.js, GLSL and CSS skills. I'm a solo full-stack developer. I have a working prototype and want it polished to the standard of a studio launch site, without losing what already works.

## What it is

You enter a birthday. Your light leaves Earth as a glowing shell, passes the Moon, the planets and the nearest stars, and then the view pulls back until the whole Milky Way is on screen. After that you explore freely: add other moments (each is its own shell of light), scrub through time, or stand on a star and look back at Earth as it was when that light left.

The feeling to aim for: **"my life is physically out there, and I can see how far it has got."** Every decision should serve that. Calm, precise and a little awe-struck. Closer to a fine observatory instrument than a sci-fi dashboard.

## What you have

- `prototype/index.html`: the whole working prototype in one file. Serve the folder (`npx serve prototype`), because it fetches its data files.
- `prototype/stars.json`: 12,919 real stars as `[x, y, z, apparent magnitude, B-V colour, name]`. Positions are in light-years, J2000 equatorial, Earth at the origin.
- `prototype/*.jpg`: Earth by day, Earth by night, clouds, and the Milky Way seen from galactic north (37 kpc across, Sun at (0, +8.2) kpc).
- `reference/*.png`: what each view looks like today. Screenshots used fallback fonts; the real ones are Newsreader and Hanken Grotesk.
- `scripts/build_data.py`: rebuilds the star list and the galaxy image. Use `--only galaxy --galaxy-size 4096` for a sharper galaxy.

The prototype has a console hook for jumping to any view. `D` is the camera distance in light-years:

```js
__map.at('earth')            // also 'solar', 'stars', 'galaxy'
__map.at('stars', {D: 3000}) // any distance in between
__map.ride(12.5)             // the trip, 12.5 seconds in
__map.choose('Vega'); __map.stand()
```

## How to work

1. Read the prototype fully and run it before writing code.
2. Work through the phases below **one at a time**. After each, stop and show me screenshots at 390, 820 and 1440 px wide, list what changed, and wait for my go-ahead.
3. Compare against `reference/` as you go. If something looks worse than the prototype, it isn't done.
4. If you disagree with an instruction, say so with a reason before doing something else.

## Stack

- Next.js (App Router), React, TypeScript in strict mode, Tailwind CSS 4, Motion for interface animation.
- Plain three.js for the scene, not React Three Fiber. The whole world is rescaled every frame, so a plain engine class is simpler and faster.
- `postprocessing` for bloom, `astronomy-engine` for planet positions, Vitest and Playwright for tests.
- Versions I checked on 16 Dec 2026: three 0.187.0, postprocessing 6.39.6 (needs three below 0.188), next 16.5.2, react 19.3.1, tailwindcss 4.3.5, astronomy-engine 2.1.19. Pin exact versions.

Suggested layout:

```
src/engine/    no React: Engine, CameraRig, Trip, and layers/ (Earth, SolarSystem, Stars, Galaxy, Shells, Rings, Labels)
src/astro/     pure functions: dates, distances, arrivals, wording. Fully unit tested
src/ui/        React components
src/store.ts   one small store shared by both
```

React must never re-render per frame. The engine writes labels and live numbers straight to the DOM.

## The one idea you must keep

The scene spans about 14 powers of ten, which ordinary coordinates can't handle. The prototype solves it like this:

- The camera always sits exactly **1 unit** from its target. Zooming changes `D`, and every object is redrawn at `(position - target) / D`. That subtraction runs in JavaScript doubles for objects and in the shader for points.
- Points further than 900 units are pulled in along the line of sight, so the real night sky sits behind Earth.
- Zoom, flights and the trip all interpolate `log(D)`, never `D`.
- Each layer fades in and out over a range of `log(D)`.

Keep this design. Don't replace it with nested scenes, a logarithmic depth buffer or fake scale jumps.

## Phase 1: port it, with no visual change

Move the prototype into the structure above and upgrade three.js from r147 to 0.187. I tested that upgrade, and three things break:

1. **The galaxy washes out.** Colour textures now need `texture.colorSpace = THREE.SRGBColorSpace`.
2. **Shell and star-flash colours turn darker and redder.** `THREE.Color` now converts hex values to linear, but the custom shaders write straight to the screen. Choose one approach: work in linear and end each custom shader with `#include <colorspace_fragment>`, or pass raw sRGB values. Apply it everywhere.
3. **"Buffer size too small for points data" errors.** The Moon's orbit line and the look-back line call `setFromPoints` on an existing geometry with more points than before. Allocate the buffers at full size up front.

Also convert `stars.json` to a compact binary file, and load the galaxy only after Earth is on screen.

**Done when:** it matches `reference/` closely, the numbers under "Facts to test" pass, and the console is clean.

## Phase 2: make the 3D beautiful

Set up the pipeline first: half-float render target, restrained bloom on emissive things only, a neutral tone mapper (not heavy ACES contrast), and dithering so the dark gradients don't band.

**Earth**
- Sharper textures (4K on desktop, 2K on phones, KTX2) and a separate cloud layer that drifts and casts a soft shadow.
- Atmospheric scattering with a thin blue limb and a warm terminator. City lights only on the night side. Sun glint only on water.

**Solar system**
- Properly textured planets and Moon, lit from the Sun's real direction. Saturn needs its rings and their shadow.
- A Sun with a hot core and soft corona, not a flat white disc.
- Orbit lines that are brightest just behind each planet and fade around the orbit.
- Fix this: bodies are drawn larger than life when they'd be too small to see, so near the centre they overlap each other and the Sun. Limit each one's size by the gap to its neighbours.

**Light shells (the hero of the product)**
- Make them feel like a thin film of light: crisp bright rim, almost clear centre, a faint shimmer, and a soft glow where the shell cuts the ring plane.
- When a shell reaches a star, that star should ignite: a quick flare in the shell's colour that settles to the star's own colour.
- The birthday shell always reads first, and other moments stay quieter.

**Stars**
- Soft, bright points with natural colour. No lens-flare spikes and no twinkling, since there's no air in space.

**Milky Way**
- A 4096 px galaxy with real depth: a thick warm bulge, dust lanes that block the light behind them, and small pink star-forming regions along the arms. It must also look right edge-on.
- Fix this: between about 500 and 20,000 light-years the view is a dull grey haze. Make it a proper transition, where the star field thickens and the arms slowly emerge.

**Camera**
- Add weight: damped rotation, inertia after a drag, and smooth zoom on wheel, trackpad and pinch. Never roll unexpectedly or cut.

## Phase 3: interface and CSS

**Visual language**
- Start from these tokens, and refine them if you can show it's better. Background `#050f13`, panel `#0d262c`, line `#2b4a51`, text `#f4efe4`, soft text `#a9bfc0`. Moment colours in order: `#ff7d5c`, `#8fd3ff`, `#f2e86d`, `#ff9ed2`, `#b9f0d9`.
- Newsreader for headlines and star names, Hanken Grotesk for everything else, with tabular numbers so live figures don't jitter.
- Colour belongs to light. Interface elements stay neutral, and only moments get colour.
- Avoid: purple gradients, neon, frosted-glass cards, HUD brackets, all-caps monospace labels, emoji, and glow on text.

**CSS foundations**
- Define colour, type scale, spacing, radius, easing, duration and z-index as tokens in Tailwind's `@theme`. No magic numbers in components.
- Use `dvh` and safe-area insets. Nothing may sit under an iPhone's notch or home bar.
- The map recentres smoothly when the headline changes length or a panel opens.

**Problems to solve**
1. **Too many controls.** Three rows sit along the bottom, and on a phone they and the header take about half the screen. During the trip, hide everything except the caption and a Skip button. Afterwards show one compact bar, with the rest in a bottom sheet on phones and a side panel on desktop.
2. **The first five seconds.** Replace the sample dates with a real opening: Earth turning slowly, one question ("When were you born?"), one date field, one button. Entering a date starts the trip.
3. **The date field.** Typing must be quick and reaching 1971 must not mean scrolling through months. Use day, month and year fields that handle paste, and show the format clearly.
4. **Finding a star.** Replace the dropdown with a searchable list showing distance and whether your light has arrived.
5. **Labels.** They're hard to read over the bright galaxy arms, and they collide near the Sun. Add a subtle backing or halo, a clear priority order, and short fades instead of popping.
6. **Look-back view.** This is the moment people will screenshot. Give it its own composition, with the sentence set large: "From Vega, Earth tonight looks as it did in November 2001. You won't be born for another 3 months."

## Phase 4: the trip

This is the product's signature, so treat it like a short film of about 40 seconds. Current pacing, which works and should only be refined:

| Seconds in | What happens |
|---|---|
| 0 to 1.6 | Hold on Earth |
| about 5 | Passes the Moon |
| 9 to 15 | Sun, Mars, Jupiter, Saturn, Uranus, Neptune |
| 16 to 19 | Voyager 1, then the Oort cloud |
| 19 to 27 | Nearest stars, with the person's age counting up |
| 28 to 34 | Pull back to the whole Milky Way |
| 34 to 38 | Hold, then return to the nearby stars |

- Passing order depends on the birthday, so compute it. Never hard-code it.
- Captions change with a calm cross-fade, and each stays up long enough to read.
- People can turn the camera during the trip without stopping it. Scrolling or Skip ends it cleanly.
- Optional sound, off by default: a low ambient bed with one soft note as each world or star is passed.

## Phase 5: speed, access and devices

- **Speed:** 60 fps on a recent iPhone and at least 30 on a mid-range Android. Lower the pixel ratio and particle count automatically if frames drop. Stop rendering when the tab is hidden, and recover if the WebGL context is lost.
- **Loading:** Earth visible within 2.5 seconds on 4G, with under 1.5 MB loaded by then. Show real progress.
- **Keyboard:** arrows turn, `+` and `-` zoom, `1` to `4` jump between scales, Space starts or skips the trip. Every control has visible focus.
- **Reduced motion:** replace flights with short cross-fades between scales, and offer the trip as steps the person clicks through.
- **Screen readers:** announce trip captions politely, and provide a plain-text summary of the results.
- **No WebGL:** show that same text summary with a still image.

## Facts to test

Freeze the clock at 16 December 2026 and write these as unit tests.

| Birthday 14 March 2002 | Expected |
|---|---|
| Light passes the Moon, Sun, Mars, Jupiter | 1.4 seconds, 8, 17 and 41 minutes |
| Saturn, Uranus, Neptune | 1 h 16 min, 2 h 53 min, 4 h 16 min |
| Voyager 1 (where it was in 2002) | 11 h 40 min |
| Stars passed | 161 |
| Next named star | Vega, around March 2027 |
| From Vega, Earth looks as it did in | November 2001, 3 months before the birth |

A birthday of 1 July 1990 gives 440 stars passed.

## Honesty rules

- Star distances aren't exact. Say "around March 2027", never a day. Beyond 30 light-years, give only the year.
- Keep the note explaining that planets are drawn larger than life, that the Milky Way is an illustration, and that the Oort cloud is predicted.
- Store dates as plain `YYYY-MM-DD` strings so a birthday never shifts between time zones.
- Credit the HYG star database (CC BY-SA 4.0) and keep the trimmed star file under that same licence. Credit NASA for the Earth images. Check and record the licence of every new texture, font and sound in `CREDITS.md`.

## Not yet

Don't build accounts, payments, a database or sharing. The next project is a gift link that opens with the recipient's light leaving Earth, so make that easy: the engine should start from one serialisable object and nothing else.

```ts
type LightMap = {
  moments: { label: string; date: string; photoUrl?: string }[]; // the first is the birthday
  from?: string; to?: string; message?: string;
};
```

## Start here

Read the prototype, run it, then reply with:

1. A short summary of how the engine works, so I know you've understood it.
2. Your plan for Phase 1, including the file structure.
3. Anything in this brief you'd change, and why.

Don't write code until I reply.
