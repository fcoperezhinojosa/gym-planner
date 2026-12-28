import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetRoutineSaveCacheForTests,
  clearRoutineSaved,
  markRoutineSaved,
  readRoutineSaved,
  routineSaveStateFromFinish,
  subscribeRoutineSaveState,
} from "../src/lib/routine-save-state";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("routineSaveStateFromFinish", () => {
  it("marca como actualizada si se guardan pesos/reps en la rutina", () => {
    expect(routineSaveStateFromFinish({ updateRoutine: true }, true)).toEqual({ status: "updated" });
  });

  it("no marca nada si el usuario elige no actualizar la rutina", () => {
    expect(routineSaveStateFromFinish({ updateRoutine: false }, true)).toBeNull();
    expect(routineSaveStateFromFinish({}, true)).toBeNull();
  });

  it("no marca actualizada si la sesión no tiene rutina", () => {
    expect(routineSaveStateFromFinish({ updateRoutine: true }, false)).toBeNull();
    expect(routineSaveStateFromFinish({ routineAction: "update" }, false)).toBeNull();
  });

  it("marca como actualizada si routineAction es update", () => {
    expect(routineSaveStateFromFinish({ routineAction: "update" }, true)).toEqual({ status: "updated" });
  });

  it("marca como creada con nombre recortado si routineAction es new", () => {
    expect(
      routineSaveStateFromFinish({ routineAction: "new", newRoutineName: "  Torso v2  " }, true),
    ).toEqual({ status: "created", routineName: "Torso v2" });
    expect(
      routineSaveStateFromFinish({ routineAction: "new", newRoutineName: "   " }, true),
    ).toBeNull();
  });
});

describe("estado persistido de rutina guardada", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", createMemoryStorage());
    _resetRoutineSaveCacheForTests();
  });

  it("persiste entre recargas y notifica a los suscriptores al guardar y limpiar", () => {
    const listener = vi.fn();
    const unsub = subscribeRoutineSaveState(listener);

    expect(readRoutineSaved(42)).toBeNull();

    markRoutineSaved(42, { status: "updated" });
    expect(readRoutineSaved(42)).toEqual({ status: "updated" });
    expect(listener).toHaveBeenCalledTimes(1);

    // Simula recarga de página (caché en memoria vacía, sessionStorage intacto)
    _resetRoutineSaveCacheForTests();
    expect(readRoutineSaved(42)).toEqual({ status: "updated" });

    clearRoutineSaved(42);
    expect(readRoutineSaved(42)).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);

    // Limpiar de nuevo cuando ya está vacío no debe emitir notificaciones extra
    clearRoutineSaved(42);
    expect(listener).toHaveBeenCalledTimes(2);

    unsub();
  });

  it("mantiene referencias estables para useSyncExternalStore", () => {
    markRoutineSaved(7, { status: "created", routineName: "Pierna B" });
    const first = readRoutineSaved(7);
    const second = readRoutineSaved(7);
    expect(first).toBe(second);
    expect(first).toEqual({ status: "created", routineName: "Pierna B" });
  });
});
