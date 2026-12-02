"use client";

import Link, { useLinkStatus } from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { startWorkout, swapCalendarDays } from "@/app/actions";
import { ActivityForm } from "@/components/ActivityForm";
import { CloseAddActivityContext } from "@/components/AddActivityContext";
import { dayEmoji, dayTitle, slotColor } from "@/components/DayBadge";
import { DayOverride } from "@/components/DayOverride";
import { DeleteActivityButton } from "@/components/DeleteActivityButton";
import { DeleteWorkoutButton } from "@/components/DeleteWorkoutButton";
import type { RoutineOption } from "@/components/SlotEditor";
import { toast } from "@/components/Toast";
import { Button, Card, PageHeader, Pill, cx } from "@/components/ui";
import type { CalendarDay } from "@/lib/data";
import { addMonths, isoWeekday, startOfMonth } from "@/lib/dates";
import { activityEmoji, activityLabel } from "@/lib/kcal";
import { MONTHS, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/labels";
import { isRedirectError, withBackParams } from "@/lib/navigation";
import { weekLetter } from "@/lib/schedule";
import { calendarCellEmojis, dayDone, doneDayEmojis, doneDayTitle } from "@/lib/week";

type NavKey = "prev" | "today" | "next";

function SwapIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M7 16 3 12l4-4M3 12h18M17 8l4 4-4 4" />
    </svg>
  );
}

function formatDayShort(date: string) {
  return `${WEEKDAYS_SHORT[isoWeekday(date) - 1]} ${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;
}

function formatDayFull(date: string) {
  return `${WEEKDAYS[isoWeekday(date) - 1]} ${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;
}

function MonthLinkLabel({
  id,
  children,
  onPendingChange,
}: {
  id: NavKey;
  children: React.ReactNode;
  onPendingChange: (id: NavKey, pending: boolean) => void;
}) {
  const { pending } = useLinkStatus();
  useEffect(() => {
    onPendingChange(id, pending);
  }, [id, pending, onPendingChange]);

  return <span className={cx("inline-flex items-center gap-1 transition-opacity", pending && "opacity-50")}>{children}</span>;
}

export function CalendarView({
  month,
  today,
  initialSelected,
  initialMoveSource = null,
  days,
  routineOptions,
  summary,
  bodyWeightKg,
  heightCm = null,
}: {
  month: string;
  today: string;
  initialSelected: string;
  initialMoveSource?: CalendarDay | null;
  days: CalendarDay[];
  routineOptions: RoutineOption[];
  summary: { done: number; minutes: number; kcal: number };
  bodyWeightKg: number;
  heightCm?: number | null;
}) {
  const [selected, setSelected] = useState(initialSelected);
  // El formulario de actividad se abre para un día concreto: al cambiar de día se cierra solo.
  const [activityFormDate, setActivityFormDate] = useState<string | null>(null);
  const [movingSourceState, setMovingSource] = useState<CalendarDay | null>(initialMoveSource);
  const [pendingSwapTargetDate, setPendingSwapTargetDate] = useState<string | null>(null);
  const [pendingNav, setPendingNav] = useState<Record<NavKey, boolean>>({ prev: false, today: false, next: false });
  const [startingWorkout, startWorkoutTransition] = useTransition();
  const [swapping, startSwapTransition] = useTransition();

  // Mantiene los datos del día origen actualizados si está en el mes visible y llega un re-render del servidor.
  const movingSource = movingSourceState
    ? (days.find((d) => d.date === movingSourceState.date) ?? movingSourceState)
    : null;
  const pendingSwapTarget = pendingSwapTargetDate
    ? (days.find((d) => d.date === pendingSwapTargetDate) ?? null)
    : null;

  const handlePendingChange = useCallback((id: NavKey, pending: boolean) => {
    setPendingNav((prev) => (prev[id] === pending ? prev : { ...prev, [id]: pending }));
  }, []);

  const syncUrl = useCallback(
    (date: string, moveDate: string | null) => {
      if (typeof window === "undefined") return;
      const moveQs = moveDate ? `&move=${moveDate}` : "";
      window.history.replaceState(null, "", `/calendario?m=${month}&d=${date}${moveQs}`);
    },
    [month],
  );

  const cancelMoveMode = useCallback(() => {
    setMovingSource(null);
    setPendingSwapTargetDate(null);
    syncUrl(selected, null);
  }, [selected, syncUrl]);

  useEffect(() => {
    if (!movingSource) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !swapping) cancelMoveMode();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [movingSource, swapping, cancelMoveMode]);

  const monthPending = pendingNav.prev || pendingNav.today || pendingNav.next;
  const [y, m] = month.split("-").map(Number);
  const sel = days.find((d) => d.date === selected) ?? days.find((d) => d.date === month) ?? days[0] ?? null;
  const selDone = sel !== null && dayDone(sel);
  const selCanMove = sel !== null && sel.date >= today && !selDone;
  const selEmoji = sel ? (selDone ? doneDayEmojis(sel).join("") : dayEmoji(sel.planned)) : "";
  const selTitle = sel ? (selDone ? doneDayTitle(sel) : dayTitle(sel.planned)) : "";
  const selPlannedTitle = sel ? dayTitle(sel.planned) : "";
  const showPlannedHint = sel !== null && selDone && sel.planned.kind !== "rest" && selPlannedTitle !== selTitle;
  const isCurrentMonth = month === startOfMonth(today);
  const showActivityForm = sel !== null && !movingSource && activityFormDate === sel.date;

  function selectDay(date: string, moveDate: string | null = movingSource?.date ?? null) {
    setSelected(date);
    syncUrl(date, moveDate);
  }

  function startMoveMode(source: CalendarDay) {
    setActivityFormDate(null);
    setPendingSwapTargetDate(null);
    setMovingSource(source);
    syncUrl(source.date, source.date);
  }

  function executeSwap(from: CalendarDay, to: CalendarDay) {
    startSwapTransition(async () => {
      try {
        const res = await swapCalendarDays(from.date, to.date);
        if (!res.ok) {
          toast(res.error, "danger");
          return;
        }
        setMovingSource(null);
        setPendingSwapTargetDate(null);
        if (days.some((x) => x.date === to.date)) {
          selectDay(to.date, null);
        } else {
          syncUrl(selected, null);
        }
        if (!res.changed) {
          toast("Ambos días ya tenían el mismo plan", "neutral");
          return;
        }
        const fromTitle = dayTitle(from.planned);
        const toTitle = dayTitle(to.planned);
        const message =
          to.planned.kind === "rest"
            ? `${fromTitle} → ${formatDayFull(to.date)}`
            : from.planned.kind === "rest"
              ? `${toTitle} → ${formatDayFull(from.date)}`
              : `${fromTitle} ↔ ${toTitle}`;

        const fromDate = from.date;
        const toDate = to.date;
        const focusFromOnUndo = days.some((x) => x.date === fromDate);
        toast(message, "good", {
          action: {
            label: "Deshacer",
            onClick: () => {
              startSwapTransition(async () => {
                try {
                  const undoRes = await swapCalendarDays(fromDate, toDate);
                  if (!undoRes.ok) {
                    toast(undoRes.error, "danger");
                    return;
                  }
                  if (focusFromOnUndo) selectDay(fromDate, null);
                  toast("Cambio deshecho", "neutral");
                } catch {
                  toast("No se pudo deshacer el cambio", "danger");
                }
              });
            },
          },
        });
      } catch {
        toast("No se pudo mover el día", "danger");
      }
    });
  }

  function handleDayCellClick(d: CalendarDay) {
    if (!movingSource) {
      selectDay(d.date, null);
      return;
    }
    if (swapping) return;
    if (d.date === movingSource.date) {
      cancelMoveMode();
      return;
    }
    if (d.date < today || dayDone(d)) return;

    if (movingSource.planned.kind === "rest" && d.planned.kind === "rest") {
      toast("Ambos días son de descanso", "neutral");
      return;
    }

    // Si alguno de los dos es descanso, mueve al instante en 1 toque (con Deshacer en el toast).
    if (movingSource.planned.kind === "rest" || d.planned.kind === "rest") {
      executeSwap(movingSource, d);
      return;
    }

    // Si ambos días tienen actividad/entreno, muestra confirmación rápida antes de permutar.
    if (pendingSwapTargetDate === d.date) {
      executeSwap(movingSource, d);
      return;
    }
    setPendingSwapTargetDate(d.date);
  }

  const moveQuery = movingSource ? `&move=${movingSource.date}` : "";
  const moveSourceTitle = movingSource ? dayTitle(movingSource.planned) : "";

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${MONTHS[m - 1]} ${y}`}
        subtitle={`${summary.done} días entrenados · ${summary.minutes} min · ${summary.kcal.toLocaleString("es-ES")} kcal`}
        action={
          <div className="flex items-center gap-1">
            {(monthPending || swapping) && (
              <span
                className="mr-1 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-muted border-t-accent"
                aria-label={swapping ? "Guardando cambio" : "Cargando mes"}
              />
            )}
            <Link
              className="rounded-lg px-3 py-2 text-sm hover:bg-card-2"
              href={`/calendario?m=${addMonths(month, -1)}${moveQuery}`}
              prefetch={true}
              aria-label="Mes anterior"
            >
              <MonthLinkLabel id="prev" onPendingChange={handlePendingChange}>
                ←
              </MonthLinkLabel>
            </Link>
            {isCurrentMonth ? (
              <button
                type="button"
                onClick={() => selectDay(today)}
                className="rounded-lg px-3 py-2 text-sm hover:bg-card-2"
              >
                Hoy
              </button>
            ) : (
              <Link
                className="rounded-lg px-3 py-2 text-sm hover:bg-card-2"
                href={movingSource ? `/calendario?move=${movingSource.date}` : "/calendario"}
                prefetch={true}
              >
                <MonthLinkLabel id="today" onPendingChange={handlePendingChange}>
                  Hoy
                </MonthLinkLabel>
              </Link>
            )}
            <Link
              className="rounded-lg px-3 py-2 text-sm hover:bg-card-2"
              href={`/calendario?m=${addMonths(month, 1)}${moveQuery}`}
              prefetch={true}
              aria-label="Mes siguiente"
            >
              <MonthLinkLabel id="next" onPendingChange={handlePendingChange}>
                →
              </MonthLinkLabel>
            </Link>
          </div>
        }
      />

      {movingSource && (
        <div
          role="region"
          aria-live="polite"
          className="gp-fade-up flex items-center justify-between gap-3 rounded-2xl border border-accent bg-accent-soft px-3.5 py-2.5 text-accent-ink"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <SwapIcon size={16} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {movingSource.planned.kind === "rest" ? "Intercambiando" : "Moviendo"}{" "}
                <span className="font-bold">{moveSourceTitle}</span>{" "}
                <span className="font-normal opacity-80">({formatDayShort(movingSource.date)})</span>
              </p>
              <p className="text-xs opacity-85">
                {swapping ? "Guardando cambio…" : "Toca el día destino en el calendario"}
              </p>
            </div>
          </div>
          <Button type="button" variant="secondary" size="sm" disabled={swapping} onClick={cancelMoveMode}>
            Cancelar
          </Button>
        </div>
      )}

      <Card
        className={cx(
          "p-2 transition-all",
          movingSource && "border-accent",
          (monthPending || swapping) && "pointer-events-none opacity-65",
          monthPending && "animate-pulse",
        )}
      >
        <div className="grid grid-cols-7 pb-1 text-center text-[11px] font-medium text-muted">
          {WEEKDAYS_SHORT.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const out = !d.date.startsWith(month.slice(0, 7));
            const done = dayDone(d);
            const missed = !done && d.date < today && d.planned.kind !== "rest";
            const isSelected = !movingSource && sel?.date === d.date;
            const isOrigin = movingSource !== null && d.date === movingSource.date;
            const isPendingTarget = pendingSwapTarget !== null && d.date === pendingSwapTarget.date;
            const canReceiveSwap = d.date >= today && !done;
            const isFreeCandidate =
              movingSource !== null &&
              !isOrigin &&
              !isPendingTarget &&
              canReceiveSwap &&
              d.planned.kind === "rest" &&
              movingSource.planned.kind !== "rest";
            const isDisabledInMove = movingSource !== null && !isOrigin && !canReceiveSwap;
            const emojis = calendarCellEmojis(d, today);

            return (
              <button
                key={d.date}
                type="button"
                disabled={isDisabledInMove || swapping}
                onClick={() => handleDayCellClick(d)}
                aria-pressed={movingSource ? isOrigin || isPendingTarget : isSelected}
                aria-label={
                  movingSource
                    ? isOrigin
                      ? `${d.date}: origen (${moveSourceTitle}). Toca para cancelar`
                      : canReceiveSwap
                        ? `Mover a ${d.date}: ${dayTitle(d.planned)}`
                        : `${d.date}: no disponible`
                    : `${d.date}: ${done ? doneDayTitle(d) : dayTitle(d.planned)}`
                }
                className={cx(
                  "relative flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg text-sm transition-colors",
                  isDisabledInMove
                    ? "pointer-events-none opacity-25"
                    : out && !isFreeCandidate && !isPendingTarget && !isOrigin && "opacity-35",
                  out && (isFreeCandidate || isPendingTarget) && "opacity-80",
                  isOrigin
                    ? "border-2 border-dashed border-accent bg-accent-soft"
                    : isPendingTarget
                      ? "bg-accent-soft ring-2 ring-accent"
                      : isFreeCandidate
                        ? "bg-mint ring-1 ring-good/60 hover:brightness-95"
                        : isSelected
                          ? "bg-accent-soft ring-2 ring-accent"
                          : "hover:bg-card-2",
                )}
              >
                <span
                  className={cx(
                    "text-xs tabular",
                    d.date === today && "font-bold text-accent-text",
                    isFreeCandidate && d.date !== today && "font-semibold text-mint-ink",
                  )}
                >
                  {Number(d.date.slice(8))}
                </span>
                <CellEmojis emojis={emojis} />
                <span
                  className="absolute bottom-1 h-1 w-4 rounded-full"
                  style={{
                    background: done ? "var(--good)" : missed ? "var(--danger)" : d.planned.kind !== "rest" ? slotColor(d.planned) : "transparent",
                    opacity: done || missed ? 1 : 0.5,
                  }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 px-2 pt-2 text-[11px] text-muted">
          <span className="flex items-center gap-1">
            <span className="h-1 w-4 rounded-full bg-good" /> Hecho
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1 w-4 rounded-full bg-danger" /> No hecho
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1 w-4 rounded-full bg-accent opacity-50" /> Planificado
          </span>
          {movingSource && movingSource.planned.kind !== "rest" && (
            <span className="flex items-center gap-1 font-semibold text-mint-ink">
              <span className="h-2 w-2 rounded-full bg-good" /> Libre
            </span>
          )}
        </div>
      </Card>

      {movingSource && pendingSwapTarget ? (
        <Card className="gp-fade-up space-y-3 border-accent p-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-accent-text">Confirmar intercambio</p>
            <h2 className="font-display text-base font-bold">
              {formatDayShort(movingSource.date)} ↔ {formatDayShort(pendingSwapTarget.date)}
            </h2>
          </div>
          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-card-2 px-3 py-2">
              <span className="min-w-0 truncate text-muted">
                {formatDayShort(movingSource.date)}:{" "}
                <span className="line-through opacity-75">{dayTitle(movingSource.planned)}</span>
              </span>
              <span className="shrink-0 font-semibold">
                → {dayEmoji(pendingSwapTarget.planned)} {dayTitle(pendingSwapTarget.planned)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-card-2 px-3 py-2">
              <span className="min-w-0 truncate text-muted">
                {formatDayShort(pendingSwapTarget.date)}:{" "}
                <span className="line-through opacity-75">{dayTitle(pendingSwapTarget.planned)}</span>
              </span>
              <span className="shrink-0 font-semibold text-accent-text">
                → {dayEmoji(movingSource.planned)} {dayTitle(movingSource.planned)}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="flex-1"
              disabled={swapping}
              onClick={() => setPendingSwapTargetDate(null)}
            >
              Elegir otro
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="flex-1"
              disabled={swapping}
              onClick={() => executeSwap(movingSource, pendingSwapTarget)}
            >
              {swapping ? "Guardando…" : "Intercambiar"}
            </Button>
          </div>
        </Card>
      ) : (
        sel && (
          <Card className={cx("space-y-3 p-4 transition-opacity", monthPending && "animate-pulse opacity-60")}>
            <div className="flex items-start gap-3">
              <span className="text-3xl">{selEmoji}</span>
              <div className="flex-1">
                <p className="text-xs text-muted">
                  {formatDayFull(sel.date)}
                  {sel.planned.weekIndex !== null && sel.planned.source !== "none" && <> · Semana {weekLetter(sel.planned.weekIndex)}</>}
                </p>
                <h2 className="text-lg font-bold">{selTitle}</h2>
                {showPlannedHint && <p className="text-xs text-muted">Planificado: {selPlannedTitle}</p>}
                {sel.planned.label && <p className="text-sm text-muted">{sel.planned.label}</p>}
                {sel.planned.source === "override" && <Pill className="mt-1">Cambiado solo este día</Pill>}
              </div>
            </div>
            {sel.sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-1 rounded-xl bg-card-2 pr-1.5 text-sm">
                <Link
                  href={withBackParams(`/sesion/${s.id}`, `/calendario?m=${month}&d=${sel.date}`, "Calendario")}
                  className="min-w-0 flex-1 truncate rounded-xl px-3 py-2 hover:bg-line"
                >
                  🏋️ {s.name} {s.finished ? `· ${s.durationMin} min · ${s.kcal} kcal` : "· en curso"}
                </Link>
                <DeleteWorkoutButton id={s.id} label={s.name} />
              </div>
            ))}
            {sel.activities.map((a) => (
              <div key={a.id} className="flex items-center gap-1 rounded-xl bg-card-2 pl-3 pr-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate py-2">
                  {activityEmoji(a.type)} {activityLabel(a.type)} · {a.durationMin} min · {a.kcal} kcal
                </span>
                <DeleteActivityButton id={a.id} label={activityLabel(a.type)} />
              </div>
            ))}
            {movingSource ? (
              <p className="text-xs text-muted">
                {movingSource.planned.kind === "rest"
                  ? "Toca otro día del calendario para intercambiarlo con este descanso."
                  : "Los días en verde están libres (descanso). Toca cualquiera para moverlo al instante, o toca otro entreno para intercambiarlos."}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {sel.date <= today && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={startingWorkout}
                    onClick={() =>
                      startWorkoutTransition(async () => {
                        try {
                          await startWorkout(sel.planned.kind === "workout" ? sel.planned.routineId : null, sel.date);
                        } catch (err) {
                          if (isRedirectError(err)) throw err;
                          toast("No se pudo abrir el entrenamiento", "danger");
                        }
                      })
                    }
                  >
                    {startingWorkout
                      ? "Abriendo..."
                      : `${sel.date === today ? "Empezar" : "Registrar"} ${
                          sel.planned.kind === "workout" && sel.planned.routineName ? sel.planned.routineName : "entreno libre"
                        }`}
                  </Button>
                )}
                {selCanMove && (
                  <Button
                    type="button"
                    size="sm"
                    variant={sel.date > today && sel.planned.kind !== "rest" ? "primary" : "secondary"}
                    onClick={() => startMoveMode(sel)}
                  >
                    <SwapIcon size={14} />
                    {sel.planned.kind === "rest" ? "Intercambiar día" : "Mover a otro día"}
                  </Button>
                )}
                {sel.date <= today && (
                  <button
                    type="button"
                    onClick={() => setActivityFormDate(showActivityForm ? null : sel.date)}
                    className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-accent-text hover:bg-accent-soft"
                  >
                    {showActivityForm ? "Cancelar" : "+ Actividad"}
                  </button>
                )}
                <DayOverride
                  key={sel.date}
                  date={sel.date}
                  current={sel.planned}
                  isOverride={sel.planned.source === "override"}
                  routines={routineOptions}
                  showAddActivity={sel.date > today}
                />
              </div>
            )}
            {showActivityForm && (
              <div className="border-t border-line pt-3">
                <CloseAddActivityContext.Provider value={() => setActivityFormDate(null)}>
                  <ActivityForm key={sel.date} today={sel.date} bodyWeightKg={bodyWeightKg} heightCm={heightCm} defaultType="other" />
                </CloseAddActivityContext.Provider>
              </div>
            )}
          </Card>
        )
      )}
    </div>
  );
}

/** Emojis de la celda: hasta 2 y "+N" si hay más, para que quepa en móvil. */
function CellEmojis({ emojis }: { emojis: string[] }) {
  if (emojis.length === 0) return <span className="text-base leading-none" />;
  const shown = emojis.slice(0, 2);
  return (
    <span className={cx("flex items-center leading-none", emojis.length > 1 ? "text-sm" : "text-base")}>
      {shown.join("")}
      {emojis.length > 2 && <span className="ml-0.5 text-[10px] font-semibold text-muted">+{emojis.length - 2}</span>}
    </span>
  );
}
