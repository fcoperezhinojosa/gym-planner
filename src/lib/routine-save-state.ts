/**
 * Estado local (sessionStorage + caché en memoria) de si los cambios de una
 * sesión recién terminada ya se guardaron en su rutina (o en una rutina nueva).
 * Evita volver a pedir "Guardar en la rutina" al cerrar FinishWorkoutDialog
 * cuando el usuario ya confirmó guardar los cambios.
 */
import type { QueuedFinish } from "./offline-queue";

export type RoutineSaveState =
  | { status: "updated" }
  | { status: "created"; routineName: string };

const PREFIX = "gym:routine-saved:";
const listeners = new Set<() => void>();
const cache = new Map<number, RoutineSaveState | null>();

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeRoutineSaveState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function routineSaveStateFromFinish(
  finish: Pick<QueuedFinish, "updateRoutine" | "routineAction" | "newRoutineName">,
  hasRoutine: boolean,
): RoutineSaveState | null {
  if (finish.routineAction === "update" && hasRoutine) {
    return { status: "updated" };
  }
  if (finish.routineAction === "new" && finish.newRoutineName?.trim()) {
    return { status: "created", routineName: finish.newRoutineName.trim() };
  }
  if (finish.updateRoutine && hasRoutine) {
    return { status: "updated" };
  }
  return null;
}

function parseSaved(raw: string | null): RoutineSaveState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as { status?: unknown; routineName?: unknown };
    if (obj.status === "updated") return { status: "updated" };
    if (obj.status === "created" && typeof obj.routineName === "string" && obj.routineName.trim()) {
      return { status: "created", routineName: obj.routineName.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

export function readRoutineSaved(sessionId: number): RoutineSaveState | null {
  if (cache.has(sessionId)) return cache.get(sessionId) ?? null;
  let value: RoutineSaveState | null = null;
  try {
    if (typeof sessionStorage !== "undefined") {
      value = parseSaved(sessionStorage.getItem(PREFIX + sessionId));
    }
  } catch {
    value = null;
  }
  cache.set(sessionId, value);
  return value;
}

export function markRoutineSaved(sessionId: number, state: RoutineSaveState): void {
  cache.set(sessionId, state);
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(PREFIX + sessionId, JSON.stringify(state));
    }
  } catch {
    /* almacenamiento lleno o bloqueado: la caché en memoria sigue cubriendo el remount */
  }
  emit();
}

export function clearRoutineSaved(sessionId: number): void {
  const prev = cache.get(sessionId);
  cache.set(sessionId, null);
  let hadStorage = false;
  try {
    if (typeof sessionStorage !== "undefined") {
      hadStorage = sessionStorage.getItem(PREFIX + sessionId) !== null;
      sessionStorage.removeItem(PREFIX + sessionId);
    }
  } catch {
    /* nada */
  }
  if (prev !== null && (prev !== undefined || hadStorage)) {
    emit();
  }
}

/** Solo para tests: limpia la caché en memoria. */
export function _resetRoutineSaveCacheForTests(): void {
  cache.clear();
}
