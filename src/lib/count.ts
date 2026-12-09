/** The text of a count-up animation at progress p (0..1): the first number in `text` scaled by p, same decimals. */
export function countFrame(text: string, p: number): string {
  const m = /^(\D*?)(\d+)(?:\.(\d+))?([^]*)$/.exec(text);
  if (!m) return text;
  const [, pre, int, dec = "", post] = m;
  const value = Number(`${int}.${dec || 0}`) * p;
  return pre + value.toFixed(dec.length) + post;
}
