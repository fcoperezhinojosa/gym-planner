/**
 * Demostraciones 3D de TalktoFit 3D Exercises v2.0.0 (MIT, ver public/licenses/talktofit-3d-exercises.txt).
 * `data/exercises-3d.json` relaciona cada ejercicio del catálogo con su animación. Solo están los que
 * hacen el mismo movimiento; el resto conserva sus fotos de free-exercise-db.
 */
import demos from "../../data/exercises-3d.json";

const VERSION = "v2.0.0";
// Fijado al commit de v2.0.0: jsDelivr lo sirve sin caducidad y no puede cambiar aunque muevan la etiqueta.
const COMMIT = "f28f0b3bc43bdb826dd366a48aceba1b00261d20";
const DEMO_DATA_URL = `https://cdn.jsdelivr.net/gh/cihataykas/talktofit-3d-exercises@${COMMIT}/data`;

export type ExerciseDemo = {
  slug: string;
  /** Carpeta de datos de la librería (clips, cuerpos y material). */
  dataUrl: string;
  /** Intensidad de cada músculo de la animación, de 0 a 1. */
  muscleShares: number[];
  /** Imágenes fijas: posición inicial y punto de máximo recorrido. */
  stills: [start: string, end: string];
};

const slugs = new Map<string, string>(Object.entries(demos.exercises));
const shares = new Map<string, number[]>(Object.entries(demos.muscleShares));

export function exerciseDemo(exerciseId: string): ExerciseDemo | null {
  const slug = slugs.get(exerciseId);
  if (!slug) return null;
  const still = (i: 0 | 1) => `/exercises-3d/${VERSION}/${slug}-${i}.webp`;
  return { slug, dataUrl: DEMO_DATA_URL, muscleShares: shares.get(slug) ?? [], stills: [still(0), still(1)] };
}

/** Imágenes de un ejercicio: las del modelo 3D si existe; si no, sus fotos. `image` es la miniatura. */
export function exerciseVisuals(exerciseId: string, photos: string[]): { images: string[]; image: string | null } {
  const demo = exerciseDemo(exerciseId);
  if (demo) return { images: demo.stills, image: demo.stills[1] };
  return { images: photos, image: photos[0] ?? null };
}
