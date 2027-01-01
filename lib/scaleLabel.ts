// What a screen reader says for each of the five stops on a scale.
export function scaleLabel(n: number, low: string, high: string): string {
  if (n <= 1) return low;
  if (n >= 5) return high;
  if (n === 3) return `Right in the middle of ${low} and ${high}`;
  return `Leaning toward ${n < 3 ? low : high}`;
}
