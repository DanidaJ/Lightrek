The star data in this folder (`stars.json`), and `public/data/stars.bin` made from it, are adapted
from the HYG database by astronexus (https://codeberg.org/astronexus/hyg) and are licensed under the
Creative Commons Attribution-ShareAlike 4.0 International licence:
https://creativecommons.org/licenses/by-sa/4.0/

Changes from HYG v4.1, made by `scripts/build_data.py`:
- Kept: stars within 112 light-years, plus stars beyond that of magnitude 6.5 or brighter. Of those,
  stars with no measured distance are placed 3,000 light-years out, and any others beyond 6,000 ly are
  brought in to 6,000 ly. Both keep their direction on the sky.
- Positions converted from parsecs to light-years and rounded (0.01 ly near, 0.1 ly far); magnitudes
  to 0.1, colour index (B−V) to 0.01, with a default where HYG has none.
- Names: proper names, with Bayer or Flamsteed names for unnamed naked-eye stars within 112 ly.
  Rigil Kentaurus is shown as Alpha Centauri, Ran as Epsilon Eridani, and Toliman (Alpha Centauri B)
  is drawn as one star with A.

`scripts/pack-stars.ts` then packs the same values into `public/data/stars.bin` without changing them.
