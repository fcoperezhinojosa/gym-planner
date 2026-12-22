import { describe, expect, it } from "vitest";
import { BOOT_FADE_OUT_MS, BOOT_MIN_MS, BOOT_STEP_1_MS, BOOT_STEP_2_MS, BOOT_VICTORY_HOLD_MS } from "../src/lib/boot-loader";
import { monotonePath, niceTicks } from "../src/lib/chart-scale";

describe("niceTicks", () => {
  it("cubre el rango con pasos redondos", () => {
    expect(niceTicks(0, 1830)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(62, 88)).toEqual([60, 70, 80, 90]);
  });
  it("no repite marcas en datos vacíos, planos o de enteros pequeños", () => {
    expect(niceTicks(0, 0, 4, true)).toEqual([0, 1, 2, 3, 4]);
    expect(niceTicks(0, 3, 4, true)).toEqual([0, 1, 2, 3]);
    for (const [a, b] of [[80, 80], [0, 0], [Infinity, -Infinity], [0.1, 0.35]]) {
      const t = niceTicks(a, b);
      expect(t.length).toBeGreaterThan(1);
      expect(new Set(t).size).toBe(t.length);
      expect(t.every(Number.isFinite)).toBe(true);
    }
  });
});

describe("monotonePath", () => {
  it("soporta 0, 1 y 2 puntos", () => {
    expect(monotonePath([])).toBe("");
    expect(monotonePath([{ x: 1, y: 2 }])).toBe("M1,2");
    expect(monotonePath([{ x: 0, y: 0 }, { x: 3, y: 3 }])).toBe("M0,0C1,1 2,2 3,3");
  });
  it("no se sale del rango de los datos en un pico", () => {
    const d = monotonePath([{ x: 0, y: 0 }, { x: 1, y: 10 }, { x: 2, y: 0 }]);
    const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(10);
  });
});

it("el arranque no retiene la app más de un segundo cuando los datos ya están", () => {
  expect(BOOT_STEP_1_MS).toBeLessThan(BOOT_STEP_2_MS);
  expect(BOOT_STEP_2_MS).toBeLessThan(BOOT_MIN_MS);
  expect(BOOT_MIN_MS + BOOT_VICTORY_HOLD_MS + BOOT_FADE_OUT_MS).toBeLessThan(1000);
});
