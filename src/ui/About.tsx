// What's to scale, what's drawn larger, what's an illustration, and where the data comes from.
export function About() {
  const link = 'text-ink underline decoration-edge underline-offset-2 hover:decoration-ink';
  return (
    <div className="space-y-3">
      <p>
        Distances are to scale all the way out, and the planets sit where they were on the date shown. Planets, the Sun and the Moon are drawn
        larger than life once they’d be too small to see.
      </p>
      <p>
        Star positions: <a className={link} href="https://codeberg.org/astronexus/hyg">HYG database</a>, CC BY-SA 4.0, trimmed to stars within 112
        light-years plus those visible to the naked eye. It misses some faint stars, and arrival dates are approximate.
      </p>
      <p>
        The Milky Way is an illustration built from its measured spiral arms and bar, since nobody has photographed it from outside. The Oort
        cloud is predicted, not seen.
      </p>
      <p className="text-small text-soft">
        Earth: NASA Blue Marble Next Generation and Black Marble. Clouds, water, Moon, planet and ring maps:{' '}
        <a className={link} href="https://www.solarsystemscope.com/textures/">
          Solar System Scope
        </a>
        , CC BY 4.0. Planet positions: Astronomy Engine.
      </p>
    </div>
  );
}
