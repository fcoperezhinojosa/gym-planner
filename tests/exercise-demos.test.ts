import fs from "node:fs";
import { describe, expect, it } from "vitest";
import demos from "../data/exercises-3d.json";
import catalog from "../data/exercises.json";
import { exerciseDemo, exerciseVisuals } from "../src/lib/exercise-demos";
import { exerciseImage, IMAGE_BASE } from "../src/lib/labels";
import { config } from "../src/proxy";
import { SPLIT_BLUEPRINTS } from "../src/lib/onboarding-templates";

describe("demostraciones 3D", () => {
  it("cada entrada apunta a un ejercicio real y tiene imágenes y músculos", () => {
    const ids = new Set(catalog.map((e) => e.id));
    for (const id of Object.keys(demos.exercises)) {
      expect(ids.has(id), id).toBe(true);
      const demo = exerciseDemo(id)!;
      expect(demo.muscleShares.length, id).toBeGreaterThan(0);
      for (const still of demo.stills) expect(fs.existsSync(`public${still}`), still).toBe(true);
    }
  });

  it("cubre todos los ejercicios de las plantillas del onboarding", () => {
    const used = [...JSON.stringify(SPLIT_BLUEPRINTS).matchAll(/"exerciseId":"([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((id) => !exerciseDemo(id))).toEqual([]);
  });

  it("sin animación conserva las fotos, también en ejercicios propios", () => {
    expect(exerciseVisuals("Atlas_Stones", ["Atlas_Stones/0.jpg"])).toEqual({ images: ["Atlas_Stones/0.jpg"], image: "Atlas_Stones/0.jpg" });
    expect(exerciseVisuals("constructor", [])).toEqual({ images: [], image: null });
    expect(exerciseImage("Atlas_Stones/0.jpg")).toBe(`${IMAGE_BASE}Atlas_Stones/0.jpg`);
    expect(exerciseImage(exerciseVisuals("Barbell_Squat", []).image!)).toBe("/exercises-3d/v2.0.0/barbell-squat-1.webp");
  });

  it("conserva los avisos de copyright y el texto de las licencias MIT", () => {
    const notice = fs.readFileSync("public/licenses/talktofit-3d-exercises.txt", "utf8");
    expect(notice).toContain("Copyright (c) 2026 Mustafa Cihat Aykaş");
    expect(notice).toContain("Copyright (c) 2026 devteamdrew");
    expect(notice).toContain(fs.readFileSync("src/vendor/talktofit-player/LICENSE", "utf8").trim());
  });

  it("las imágenes y la licencia se sirven sin sesión; las páginas siguen protegidas", () => {
    const guarded = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
    expect(guarded(exerciseDemo("Barbell_Squat")!.stills[0])).toBe(false);
    expect(guarded("/licenses/talktofit-3d-exercises.txt")).toBe(false);
    expect(guarded("/ejercicios/Barbell_Squat")).toBe(true);
    expect(guarded("/rutinas")).toBe(true);
  });
});
