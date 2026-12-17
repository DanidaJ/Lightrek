/** Park–Miller minimal standard generator: the prototype's galaxy uses it, and now the dust belts do too. */
export function lcg(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
