/**
 * Whether a phone is drawing at half speed, from the gaps between a run of
 * its frames, in milliseconds. An iPhone in Low Power Mode, or one too hot,
 * draws a frame about every 33ms however little there is to do; a quick phone
 * draws one every 16ms or 8ms, with now and then a long one when it is busy.
 * So the shortest gap decides, not the average. Gaps of 100ms or more are a
 * stall or a hidden page, never a rate, and are left out. With too few gaps
 * left it cannot tell, and says null.
 */
export function atHalfRate(gaps: readonly number[]): boolean | null {
  const kept = gaps.filter((gap) => gap > 0 && gap < 100);
  if (kept.length < 8) return null;
  return Math.min(...kept) > 25;
}
