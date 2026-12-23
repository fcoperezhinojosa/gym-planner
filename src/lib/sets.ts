export interface SetLike {
  reps: number;
  weightKg: number;
  completed?: boolean;
}

export type SetField = "reps" | "weightKg";

/**
 * Cambia el valor de una serie y lo propaga a las demás series del mismo
 * ejercicio que tenían el mismo valor anterior y que aún no están completadas.
 * Así 3×12 kg → 3×16 kg con un solo cambio, y una pirámide 12/14/16 no se rompe.
 */
export function propagate<T extends SetLike>(sets: T[], index: number, field: SetField, value: number): T[] {
  const old = sets[index]?.[field];
  if (old === undefined) return sets;
  return sets.map((s, i) => {
    if (i === index) return { ...s, [field]: value };
    if (s[field] === old && !s.completed) return { ...s, [field]: value };
    return s;
  });
}

/** Fuerza el valor en todas las series no completadas. */
export function applyToAll<T extends SetLike>(sets: T[], field: SetField, value: number): T[] {
  return sets.map((s) => (s.completed ? s : { ...s, [field]: value }));
}

/** Nueva serie copiando la última (o valores por defecto). */
export function nextSet<T extends SetLike>(sets: T[], fallback: SetLike = { reps: 10, weightKg: 0 }): SetLike {
  const last = sets[sets.length - 1] ?? fallback;
  return { reps: last.reps, weightKg: last.weightKg, completed: false };
}

type SetValues = { reps: number; weightKg: number };
const sameValues = (a: SetValues, b: SetValues) => a.reps === b.reps && a.weightKg === b.weightKg;

/** ¿Ha cambiado algún peso o rep? Quitar series, o añadir copias de la última, no cuenta como cambio. */
export function setValuesChanged(before: SetValues[], after: SetValues[]): boolean {
  if (after.length < before.length) {
    let i = 0;
    for (const x of before) if (i < after.length && sameValues(x, after[i])) i++;
    return i < after.length;
  }
  return after.some((x, i) => {
    const ref = before[i] ?? before[before.length - 1];
    return !ref || !sameValues(x, ref);
  });
}

/**
 * Fecha de cambio de un ejercicio al reemplazar la rutina entera (API o IA conectada): ahora si cambian
 * sus pesos o reps, y la que tuviera si no. Todo a 0 kg significa que no se enviaron pesos.
 */
export function replacedSetsUpdatedAt(
  before: { sets: SetValues[]; setsUpdatedAt: Date | null } | undefined,
  after: SetValues[],
  now: Date,
): Date | null {
  if (!before) return null;
  const weightsOmitted = before.sets.some((x) => x.weightKg > 0) && after.every((x) => x.weightKg === 0);
  return !weightsOmitted && setValuesChanged(before.sets, after) ? now : before.setsUpdatedAt;
}

/**
 * Series con las que empieza un entreno: el número y el tipo de la rutina, con los pesos y reps
 * de la última vez, salvo que la rutina se haya cambiado después de ese entreno.
 */
export function prefillSets<T extends SetValues>(
  template: T[],
  last: { endedAtMs: number; sets: SetValues[] } | undefined,
  setsUpdatedAt: Date | null,
): T[] {
  if (!last?.sets.length || (setsUpdatedAt && setsUpdatedAt.getTime() > last.endedAtMs)) return template;
  return template.map((x, k) => {
    const p = last.sets[k] ?? last.sets[last.sets.length - 1];
    return { ...x, reps: p.reps, weightKg: p.weightKg };
  });
}
