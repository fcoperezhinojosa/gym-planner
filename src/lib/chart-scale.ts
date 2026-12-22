/** Escala "redonda" para un eje: pasos de 1, 2, 2,5 o 5 × 10ⁿ que cubren [min, max]. */
export function niceTicks(min: number, max: number, count = 5, integers = false): number[] {
  const lo = Number.isFinite(min) ? min : 0;
  const hi = Number.isFinite(max) && max > lo ? max : lo + (integers ? count : 1);
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * (1 - 1e-9)) ?? 10 * mag;
  if (integers) step = Math.max(1, Math.ceil(step));
  const start = Math.floor(lo / step + 1e-9);
  const end = Math.ceil(hi / step - 1e-9);
  return Array.from({ length: end - start + 1 }, (_, i) => Number(((start + i) * step).toFixed(6)));
}

/** Curva cúbica monótona (Fritsch–Carlson, como `monotone` de d3): no inventa picos entre puntos. */
export function monotonePath(points: readonly { x: number; y: number }[]): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => Number(v.toFixed(3));
  let d = `M${f(points[0].x)},${f(points[0].y)}`;
  if (n === 1) return d;
  const slope = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const m = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1];
    const b = slope[i];
    if (a * b <= 0) return 0;
    const ha = points[i].x - points[i - 1].x;
    const hb = points[i + 1].x - points[i].x;
    return (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  });
  for (let i = 0; i < n - 1; i++) {
    const h = (points[i + 1].x - points[i].x) / 3;
    d += `C${f(points[i].x + h)},${f(points[i].y + m[i] * h)} ${f(points[i + 1].x - h)},${f(points[i + 1].y - m[i + 1] * h)} ${f(points[i + 1].x)},${f(points[i + 1].y)}`;
  }
  return d;
}
