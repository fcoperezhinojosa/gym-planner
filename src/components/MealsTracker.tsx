"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  addFavoriteMealToDate,
  deleteMealLog,
  saveMealLog,
  toggleMealFavorite,
} from "@/app/actions";
import type { MealItemEntry } from "@/db/schema";
import type { MealLogRow } from "@/lib/data";
import type { ComputedTargets } from "@/lib/goals";
import { compressMealImage } from "@/lib/image-compress";
import {
  guessMealTypeByHour,
  MEAL_TYPES,
  recalculateMealTotals,
  scaleMealItems,
  summarizeDailyMeals,
  updateItemGrams,
  type MealType,
} from "@/lib/meals";
import { toast } from "./Toast";
import { Button, Card, cx, input, label } from "./ui";

type Mode = "photo" | "text" | "favorites" | "manual";

type DraftMeal = {
  title: string;
  mealType: MealType;
  items: MealItemEntry[];
  baseItems: MealItemEntry[];
  scale: number;
  confidence: string | null;
  notes: string | null;
  source: "photo_ai" | "text_ai";
  userContext: string;
  isFavorite: boolean;
};

const SCALES = [0.5, 0.75, 1, 1.25, 1.5];

export function MealsTracker({
  date,
  isToday,
  aiConnected,
  meals,
  favorites,
  targets,
  burnedTodayKcal,
  exerciseTodayKcal,
}: {
  date: string;
  isToday: boolean;
  aiConnected: boolean;
  meals: MealLogRow[];
  favorites: MealLogRow[];
  targets: ComputedTargets;
  burnedTodayKcal: number;
  exerciseTodayKcal: number;
}) {
  const [mode, setMode] = useState<Mode>(aiConnected ? "photo" : "manual");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [userContext, setUserContext] = useState("");
  const [textDescription, setTextDescription] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftMeal | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);

  // Manual state
  const [manualTitle, setManualTitle] = useState("");
  const [manualType, setManualType] = useState<MealType>(() => guessMealTypeByHour(new Date().getHours()));
  const [manualKcal, setManualKcal] = useState("");
  const [manualProtein, setManualProtein] = useState("");
  const [manualCarbs, setManualCarbs] = useState("");
  const [manualFat, setManualFat] = useState("");
  const [manualFav, setManualFav] = useState(false);

  const totals = summarizeDailyMeals(meals);
  const balance = totals.kcal - burnedTodayKcal;
  const remainingTarget = targets.targetDailyKcal - totals.kcal;
  const proteinPct = Math.min(100, Math.round((totals.proteinG / Math.max(1, targets.proteinG)) * 100));
  const proteinMissing = Math.max(0, Math.round(targets.proteinG - totals.proteinG));
  const carbsPct = Math.min(100, Math.round((totals.carbsG / Math.max(1, targets.carbsG)) * 100));
  const fatPct = Math.min(100, Math.round((totals.fatG / Math.max(1, targets.fatG)) * 100));

  async function runAnalyze(opts: { img?: string; text?: string; note?: string }) {
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await fetch("/api/ai/meals/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: opts.img || undefined,
          mediaType: "image/jpeg",
          textDescription: opts.text || undefined,
          userContext: opts.note || undefined,
          localHour: new Date().getHours(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalyzeError(data.error ?? "No se pudo analizar la comida");
        return;
      }
      setDraft({
        title: data.title,
        mealType: data.mealType,
        items: data.items,
        baseItems: data.items,
        scale: 1,
        confidence: data.confidence ?? null,
        notes: data.notes ?? null,
        source: opts.img ? "photo_ai" : "text_ai",
        userContext: opts.note ?? "",
        isFavorite: false,
      });
    } catch {
      setAnalyzeError("Error de red al contactar con Gemini");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setAnalyzeError(null);
    try {
      const compressed = await compressMealImage(file);
      setPreviewUrl(compressed.dataUrl);
      setImageBase64(compressed.base64);
      await runAnalyze({ img: compressed.base64, note: userContext });
    } catch {
      setAnalyzeError("No se pudo procesar la foto seleccionada");
    }
  }

  const draftTotals = draft ? recalculateMealTotals(draft.items) : null;

  return (
    <div className="space-y-4">
      {/* Tarjeta principal de Balance Calórico y Proteína */}
      <Card className="space-y-4 rounded-3xl p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-surface p-3">
            <span className="block text-[11px] font-semibold text-muted">Comido</span>
            <span className="mt-0.5 block font-display text-xl font-bold tabular text-fg">
              {totals.kcal.toLocaleString("es-ES")}
            </span>
            <span className="block text-[11px] text-muted tabular">
              meta {targets.targetDailyKcal.toLocaleString("es-ES")}
            </span>
          </div>
          <div className="rounded-2xl bg-surface p-3">
            <span className="block text-[11px] font-semibold text-muted">Gastado</span>
            <span className="mt-0.5 block font-display text-xl font-bold tabular text-fg">
              {burnedTodayKcal.toLocaleString("es-ES")}
            </span>
            <span className="block text-[11px] text-muted tabular">
              entreno {exerciseTodayKcal.toLocaleString("es-ES")}
            </span>
          </div>
          <div
            className={cx(
              "rounded-2xl p-3",
              totals.count === 0 ? "bg-surface" : balance <= 0 ? "bg-mint text-mint-ink" : "bg-warn-soft text-warn",
            )}
          >
            <span className="block text-[11px] font-semibold opacity-80">Balance</span>
            <span className="mt-0.5 block font-display text-xl font-bold tabular">
              {totals.count === 0 ? "—" : `${balance > 0 ? "+" : "−"}${Math.abs(balance).toLocaleString("es-ES")}`}
            </span>
            <span className="block text-[11px] font-medium opacity-85">
              {totals.count === 0 ? "sin comidas" : balance <= 0 ? "déficit" : "superávit"}
            </span>
          </div>
        </div>

        {/* 3 tarjetas de macros con anillos SVG */}
        <div className="grid grid-cols-3 gap-2">
          <MacroRingCard
            label="Proteína"
            currentG={totals.proteinG}
            targetG={targets.proteinG}
            pct={proteinPct}
            color="var(--series-2)"
            featured
          />
          <MacroRingCard
            label="Carbs"
            currentG={totals.carbsG}
            targetG={targets.carbsG}
            pct={carbsPct}
            color="var(--accent)"
          />
          <MacroRingCard
            label="Grasas"
            currentG={totals.fatG}
            targetG={targets.fatG}
            pct={fatPct}
            color="var(--periwinkle)"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1 text-xs text-muted">
          <span>
            {proteinMissing > 0 ? (
              <>
                Faltan <strong className="font-semibold text-accent-text tabular">{proteinMissing} g</strong> de proteína
              </>
            ) : (
              <strong className="font-semibold text-good">Proteína cumplida ✓</strong>
            )}
          </span>
          <span
            className={cx(
              "font-semibold tabular",
              remainingTarget >= 0 ? "text-fg" : "text-warn",
            )}
          >
            {remainingTarget >= 0
              ? `${remainingTarget.toLocaleString("es-ES")} kcal rest.`
              : `+${Math.abs(remainingTarget).toLocaleString("es-ES")} kcal`}
          </span>
        </div>
      </Card>

      {/* Selector de método de registro */}
      <Card className="space-y-3.5 rounded-3xl p-4">
        <div role="tablist" className="grid grid-cols-4 gap-1 rounded-2xl bg-card-2 p-1 text-xs font-semibold">
          {(
            [
              { id: "photo", label: "📸 Foto" },
              { id: "text", label: "✍️ Texto IA" },
              { id: "favorites", label: "⭐ Favoritas" },
              { id: "manual", label: "⚡ Manual" },
            ] as { id: Mode; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mode === t.id}
              onClick={() => {
                setMode(t.id);
                setAnalyzeError(null);
              }}
              className={cx(
                "h-9 cursor-pointer rounded-xl transition",
                mode === t.id ? "bg-card text-fg shadow-xs" : "text-muted hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(mode === "photo" || mode === "text") && !aiConnected && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/40 bg-accent-soft p-3.5 text-xs text-accent-ink">
            <span>Conecta tu API Key gratuita de Google Gemini para analizar platos y etiquetas con IA.</span>
            <Link href="/perfil" className="rounded-xl bg-accent px-3 py-1.5 font-bold text-accent-fg">
              Conectar en Perfil →
            </Link>
          </div>
        )}

        {mode === "photo" && aiConnected && (
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void handleFileSelected(f);
              }}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void handleFileSelected(f);
              }}
            />

            <div>
              <label className={label} htmlFor="meal-photo-context">
                Nota opcional antes de la foto (mejora la precisión)
              </label>
              <input
                id="meal-photo-context"
                value={userContext}
                onChange={(e) => setUserContext(e.target.value)}
                placeholder="Ej: 1 cucharada de aceite, ración grande, sin salsa…"
                className={input}
              />
            </div>

            <button
              type="button"
              disabled={analyzing}
              onClick={() => fileRef.current?.click()}
              className="flex h-14 w-full cursor-pointer items-center justify-between rounded-full bg-accent pl-5 pr-2 text-base font-bold text-accent-fg transition hover:brightness-110 active:scale-[.99] disabled:opacity-60"
            >
              <span>{analyzing ? "Analizando plato con Gemini…" : "Hacer foto del plato"}</span>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg text-accent">
                📸
              </span>
            </button>
            <div className="flex flex-col items-center gap-1 text-center text-[11px] text-muted">
              <p>
                Abre la cámara directamente. La foto solo se envía a Gemini para estimar macros y no se guarda en la base de datos.
              </p>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => galleryRef.current?.click()}
                className="cursor-pointer underline decoration-line underline-offset-2 hover:text-fg disabled:opacity-50"
              >
                O elegir una imagen de la galería
              </button>
            </div>
          </div>
        )}

        {mode === "text" && aiConnected && (
          <div className="space-y-3">
            <div>
              <label className={label} htmlFor="meal-text-desc">
                Describe lo que has comido
              </label>
              <textarea
                id="meal-text-desc"
                rows={2}
                value={textDescription}
                onChange={(e) => setTextDescription(e.target.value)}
                placeholder="Ej: 200g de pechuga de pollo a la plancha, 150g de arroz cocido y un yogur proteico"
                className="w-full rounded-xl border border-line bg-card p-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </div>
            <Button
              type="button"
              disabled={analyzing || !textDescription.trim()}
              onClick={() => void runAnalyze({ text: textDescription, note: userContext })}
              className="w-full"
            >
              {analyzing ? "Calculando macros con Gemini…" : "Calcular calorías y macros"}
            </Button>
          </div>
        )}

        {mode === "favorites" && (
          <div className="space-y-2">
            {favorites.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">
                Marca cualquier comida con ⭐ para repetirla aquí en 1 toque sin gastar cuota de IA.
              </p>
            ) : (
              <ul className="space-y-2">
                {favorites.map((fav) => (
                  <li key={fav.id} className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg">{fav.title}</p>
                      <p className="text-xs text-muted tabular">
                        {fav.kcal} kcal · {fav.proteinG}g P · {fav.carbsG}g C · {fav.fatG}g G
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          try {
                            await addFavoriteMealToDate(fav.id, date);
                            toast("Comida añadida ✓");
                          } catch {
                            toast("No se pudo añadir la comida", "danger");
                          }
                        })
                      }
                    >
                      + Añadir
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {mode === "manual" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await saveMealLog({
                  date,
                  mealType: manualType,
                  title: manualTitle || MEAL_TYPES[manualType].label,
                  kcal: Number(manualKcal) || 0,
                  proteinG: Number(manualProtein) || 0,
                  carbsG: Number(manualCarbs) || 0,
                  fatG: Number(manualFat) || 0,
                  source: "manual",
                  isFavorite: manualFav,
                }).catch(() => ({ ok: false, error: "No se pudo guardar. Revisa la conexión." }));
                if (!res.ok) {
                  toast(res.error ?? "No se pudo guardar", "danger");
                  return;
                }
                setManualTitle("");
                setManualKcal("");
                setManualProtein("");
                setManualCarbs("");
                setManualFat("");
                setManualFav(false);
                toast("Comida guardada ✓");
              });
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem]">
              <div>
                <label className={label} htmlFor="man-title">
                  Comida
                </label>
                <input
                  id="man-title"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Ej: Batido de proteína y plátano"
                  className={input}
                />
              </div>
              <div>
                <label className={label} htmlFor="man-type">
                  Momento
                </label>
                <select
                  id="man-type"
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value as MealType)}
                  className={input}
                >
                  {(Object.entries(MEAL_TYPES) as [MealType, { label: string; emoji: string }][]).map(([id, m]) => (
                    <option key={id} value={id}>
                      {m.emoji} {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className={label} htmlFor="man-kcal">
                  Kcal *
                </label>
                <input
                  id="man-kcal"
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  min={0}
                  value={manualKcal}
                  onChange={(e) => setManualKcal(e.target.value)}
                  placeholder="450"
                  className={input}
                />
              </div>
              <div>
                <label className={label} htmlFor="man-p">
                  Prot (g)
                </label>
                <input
                  id="man-p"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  value={manualProtein}
                  onChange={(e) => setManualProtein(e.target.value)}
                  placeholder="35"
                  className={input}
                />
              </div>
              <div>
                <label className={label} htmlFor="man-c">
                  Carb (g)
                </label>
                <input
                  id="man-c"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  value={manualCarbs}
                  onChange={(e) => setManualCarbs(e.target.value)}
                  placeholder="40"
                  className={input}
                />
              </div>
              <div>
                <label className={label} htmlFor="man-f">
                  Grasa (g)
                </label>
                <input
                  id="man-f"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  value={manualFat}
                  onChange={(e) => setManualFat(e.target.value)}
                  placeholder="12"
                  className={input}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={manualFav}
                onChange={(e) => setManualFav(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Guardar también en ⭐ Favoritas para repetir en 1 toque
            </label>

            <Button disabled={pending || !manualKcal} className="w-full">
              Guardar comida
            </Button>
          </form>
        )}

        {analyzeError && <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{analyzeError}</p>}

        {/* Revisión interactiva del análisis de Gemini antes de guardar */}
        {draft && draftTotals && (
          <div className="space-y-3 rounded-2xl border-[1.5px] border-accent bg-surface p-3.5">
            <div className="flex items-start gap-3">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Vista previa local"
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded-lg border border-line bg-card px-2.5 py-1.5 font-display text-sm font-bold text-fg outline-none focus:border-accent"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={draft.mealType}
                    onChange={(e) => setDraft({ ...draft, mealType: e.target.value as MealType })}
                    className="rounded-lg border border-line bg-card px-2 py-1 text-xs font-semibold"
                  >
                    {(Object.entries(MEAL_TYPES) as [MealType, { label: string; emoji: string }][]).map(([id, m]) => (
                      <option key={id} value={id}>
                        {m.emoji} {m.label}
                      </option>
                    ))}
                  </select>
                  {draft.confidence && (
                    <span className="rounded-full bg-card-2 px-2.5 py-0.5 text-[11px] text-muted">
                      Confianza {draft.confidence === "high" ? "alta" : draft.confidence === "medium" ? "media" : "orientativa"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {draft.notes && <p className="rounded-xl bg-card p-2.5 text-xs text-muted">💡 {draft.notes}</p>}

            {/* Multiplicador rápido de porción */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted">Tamaño de ración</span>
              <div className="flex gap-1">
                {SCALES.map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        scale: sc,
                        items: scaleMealItems(draft.baseItems, sc),
                      })
                    }
                    className={cx(
                      "cursor-pointer rounded-lg px-2 py-1 text-xs font-bold tabular transition",
                      draft.scale === sc ? "bg-accent text-accent-fg" : "bg-card text-muted hover:text-fg",
                    )}
                  >
                    ×{sc}
                  </button>
                ))}
              </div>
            </div>

            {/* Desglose editable por ingrediente */}
            <ul className="space-y-1.5">
              {draft.items.map((it, idx) => (
                <li key={idx} className="grid grid-cols-[1fr_4.5rem_auto] items-center gap-2 rounded-xl bg-card px-2.5 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-fg">{it.name}</p>
                    <p className="text-[11px] text-muted tabular">
                      {it.kcal} kcal · {it.proteinG}P · {it.carbsG}C · {it.fatG}G
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      aria-label={`Gramos de ${it.name}`}
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min={0}
                      value={it.grams}
                      onChange={(e) => {
                        const g = Number(e.target.value);
                        if (!Number.isFinite(g) || g < 0) return;
                        // Siempre desde los valores originales: al teclear se pasa por 0, 1, 15… y se perderían los macros.
                        const nextItems = draft.items.map((row, k) => (k === idx ? updateItemGrams(draft.baseItems[idx] ?? row, g) : row));
                        setDraft({ ...draft, items: nextItems });
                      }}
                      className="h-8 w-full rounded-lg border border-line bg-card-2 text-center text-xs font-bold tabular"
                    />
                    <span className="text-[11px] text-muted">g</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Quitar ${it.name}`}
                    onClick={() => {
                      const nextItems = draft.items.filter((_, k) => k !== idx);
                      const nextBase = draft.baseItems.filter((_, k) => k !== idx);
                      setDraft(nextItems.length ? { ...draft, items: nextItems, baseItems: nextBase } : null);
                    }}
                    className="cursor-pointer px-1 text-muted hover:text-danger"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between rounded-xl bg-accent-soft px-3 py-2 text-xs font-bold text-accent-ink tabular">
              <span>Total estimado</span>
              <span>
                {draftTotals.kcal} kcal · {draftTotals.proteinG}g P · {draftTotals.carbsG}g C · {draftTotals.fatG}g G
              </span>
            </div>

            {imageBase64 && (
              <div className="flex gap-2">
                <input
                  value={userContext}
                  onChange={(e) => setUserContext(e.target.value)}
                  placeholder="Corregir con IA (ej. 'es pavo, no pollo')"
                  className="h-9 flex-1 rounded-xl border border-line bg-card px-3 text-xs outline-none focus:border-accent"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={analyzing || !userContext.trim()}
                  onClick={() => void runAnalyze({ img: imageBase64, note: userContext })}
                >
                  Recalcular
                </Button>
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={draft.isFavorite}
                onChange={(e) => setDraft({ ...draft, isFavorite: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Guardar en ⭐ Favoritas
            </label>

            <div className="flex gap-2">
              <Button
                type="button"
                disabled={pending}
                className="flex-1"
                onClick={() =>
                  start(async () => {
                    const res = await saveMealLog({
                      date,
                      mealType: draft.mealType,
                      title: draft.title,
                      kcal: draftTotals.kcal,
                      proteinG: draftTotals.proteinG,
                      carbsG: draftTotals.carbsG,
                      fatG: draftTotals.fatG,
                      items: draft.items,
                      source: draft.source,
                      aiConfidence: draft.confidence,
                      aiNotes: draft.notes,
                      userContext: draft.userContext || null,
                      isFavorite: draft.isFavorite,
                    }).catch(() => ({ ok: false, error: "No se pudo guardar. Revisa la conexión." }));
                    if (!res.ok) {
                      toast(res.error ?? "No se pudo guardar", "danger");
                      return;
                    }
                    setDraft(null);
                    setPreviewUrl(null);
                    setImageBase64(null);
                    setTextDescription("");
                    setUserContext("");
                    toast("Comida registrada ✓");
                  })
                }
              >
                Confirmar y añadir ({draftTotals.kcal} kcal)
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(null);
                  setPreviewUrl(null);
                  setImageBase64(null);
                }}
              >
                Descartar
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Diario de comidas del día */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-base font-bold">{isToday ? "Comidas de hoy" : "Comidas registradas"}</h2>
          <span className="text-xs text-muted tabular">{meals.length} registros</span>
        </div>

        {meals.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted">
            Aún no has registrado ninguna comida este día. Haz una foto a tu plato o añade una favorita.
          </Card>
        ) : (
          <ul className="space-y-2">
            {meals.map((m) => {
              const meta = MEAL_TYPES[m.mealType as MealType] ?? MEAL_TYPES.lunch;
              return (
                <li key={m.id}>
                  <Card className="p-3.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card-2 text-lg" aria-hidden="true">
                        {meta.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-muted">{meta.label}</span>
                          {m.source === "photo_ai" && <span className="text-[10px] text-accent-text">· IA Foto</span>}
                          {m.source === "text_ai" && <span className="text-[10px] text-accent-text">· IA Texto</span>}
                        </div>
                        <p className="truncate font-semibold text-fg">{m.title}</p>
                        <p className="mt-0.5 text-xs text-muted tabular">
                          <strong className="text-fg">{m.kcal} kcal</strong> · {m.proteinG}g P · {m.carbsG}g C · {m.fatG}g G
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title={m.isFavorite ? "Quitar de favoritas" : "Guardar en favoritas"}
                          aria-label={m.isFavorite ? "Quitar de favoritas" : "Guardar en favoritas"}
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              try {
                                await toggleMealFavorite(m.id);
                              } catch {
                                toast("No se pudo actualizar la favorita", "danger");
                              }
                            })
                          }
                          className={cx(
                            "flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition",
                            m.isFavorite ? "text-warn" : "text-muted opacity-50 hover:opacity-100",
                          )}
                        >
                          ★
                        </button>
                        <button
                          type="button"
                          title="Borrar comida"
                          aria-label={`Borrar ${m.title}`}
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              try {
                                await deleteMealLog(m.id);
                                toast("Comida eliminada");
                              } catch {
                                toast("No se pudo borrar la comida", "danger");
                              }
                            })
                          }
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-muted transition hover:bg-danger/10 hover:text-danger"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

const MACRO_RING_RADIUS = 22;
const MACRO_RING_CIRCUMFERENCE = 2 * Math.PI * MACRO_RING_RADIUS;

function MacroRingCard({
  label: title,
  currentG,
  targetG,
  pct,
  color,
  featured = false,
}: {
  label: string;
  currentG: number;
  targetG: number;
  pct: number;
  color: string;
  featured?: boolean;
}) {
  const clampedPct = Math.max(0, Math.min(100, pct));
  const dashOffset = MACRO_RING_CIRCUMFERENCE - (clampedPct / 100) * MACRO_RING_CIRCUMFERENCE;
  const formattedCurrent = Number.isInteger(currentG)
    ? String(currentG)
    : currentG.toFixed(1).replace(/\.0$/, "");

  return (
    <div
      className={cx(
        "flex flex-col justify-between rounded-2xl border bg-surface p-2.5 text-center",
        featured ? "border-[var(--series-2)]" : "border-line",
      )}
    >
      <span
        className={cx(
          "truncate text-xs",
          featured ? "font-display font-bold text-fg" : "font-semibold text-muted",
        )}
      >
        {title}
      </span>

      <div
        role="progressbar"
        aria-label={title}
        aria-valuenow={clampedPct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative mx-auto my-2 flex h-14 w-14 items-center justify-center"
      >
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
          <circle
            cx="28"
            cy="28"
            r={MACRO_RING_RADIUS}
            fill="none"
            stroke="var(--card-2)"
            strokeWidth="5.5"
          />
          <circle
            cx="28"
            cy="28"
            r={MACRO_RING_RADIUS}
            fill="none"
            stroke={color}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={MACRO_RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        <span className="absolute text-xs font-bold tabular text-fg">{clampedPct}%</span>
      </div>

      <div>
        <div className="font-display text-sm font-bold leading-tight tabular text-fg">
          {formattedCurrent} g
        </div>
        <div className="text-[11px] tabular text-muted">de {targetG} g</div>
      </div>
    </div>
  );
}
