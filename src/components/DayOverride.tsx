"use client";

import { useTransition } from "react";
import { setOverride } from "@/app/actions";
import { type DaySlot } from "@/lib/schedule";
import { ActionPanel } from "./ActionPanel";
import { SlotEditor, type RoutineOption } from "./SlotEditor";
import { toast } from "./Toast";

/** Abre el editor con una actividad más ya añadida (en descanso, pasa a ser la principal). */
export function withExtraActivity(slot: DaySlot): DaySlot {
  if (slot.kind === "rest") return { ...slot, kind: "activity", activityType: "walking", extraActivities: [] };
  const used = new Set([...slot.extraActivities, slot.activityType]);
  const next = ["walking", "elliptical", "padel", "running", "cycling"].find((a) => !used.has(a)) ?? "other";
  return { ...slot, extraActivities: [...slot.extraActivities, next] };
}

/** Panel compartido para editar o restablecer el plan de un día concreto. */
export function DayOverridePanel({
  date,
  initial,
  isOverride,
  routines,
  title,
  hint,
  onClose,
}: {
  date: string;
  initial: DaySlot;
  isOverride: boolean;
  routines: RoutineOption[];
  title: string;
  hint: string;
  onClose: () => void;
}) {
  const [pending, start] = useTransition();
  return (
    <ActionPanel title={title} hint={hint}>
      <SlotEditor
        initial={initial}
        routines={routines}
        pending={pending}
        onCancel={onClose}
        onReset={
          isOverride
            ? () =>
                start(async () => {
                  try {
                    await setOverride(date, null);
                    onClose();
                    toast("Vuelto al plan original");
                  } catch {
                    toast("No se pudo restablecer el plan", "danger");
                  }
                })
            : undefined
        }
        resetLabel="Volver al plan"
        onSave={(slot) =>
          start(async () => {
            try {
              await setOverride(date, slot);
              onClose();
              toast("Cambios del día guardados");
            } catch {
              toast("No se pudieron guardar los cambios", "danger");
            }
          })
        }
      />
    </ActionPanel>
  );
}
