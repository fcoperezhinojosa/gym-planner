"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  deleteBodyCompositionLog,
  deleteHealthProtocol,
  deleteLabResult,
  saveBodyCompositionLog,
  saveHealthProtocol,
  saveLabResult,
  toggleHealthProtocolEnd,
} from "@/app/actions";
import type { LabMarkerEntry, LabMarkerStatus } from "@/db/schema";
import {
  computeLabMarkerStatus,
  LAB_MARKER_STATUS_META,
  PROTOCOL_CATEGORIES,
  PROTOCOL_CATEGORY_LIST,
  PROTOCOL_PRESETS,
  type BodyCompositionRow,
  type HealthProtocolRow,
  type LabResultRow,
  type ProtocolCategory,
} from "@/lib/health-history";
import { compressMealImage } from "@/lib/image-compress";
import { Button, Card, cx, Empty, input, label, Pill } from "./ui";

type TabId = "scale" | "labs" | "protocols";

type Props = {
  today: string;
  aiConnected: boolean;
  bodyCompositions: BodyCompositionRow[];
  labResults: LabResultRow[];
  protocols: HealthProtocolRow[];
};

type ScaleDraft = {
  date: string;
  weightKg: string;
  bodyFatPct: string;
  bodyWaterPct: string;
  muscleMassKg: string;
  musclePct: string;
  visceralFat: string;
  proteinPct: string;
  boneMassKg: string;
  bmrKcal: string;
  metabolicAge: string;
  bmi: string;
  subcutaneousFatPct: string;
  extraMetrics: Record<string, number | string>;
  source: string;
  notes: string;
};

type LabMarkerDraft = {
  name: string;
  value: string;
  unit: string;
  refMin: string;
  refMax: string;
  refText: string;
  status: LabMarkerStatus;
  category: string;
};

type LabDraft = {
  id: number | null;
  date: string;
  title: string;
  labName: string;
  summary: string;
  notes: string;
  source: string;
  markers: LabMarkerDraft[];
};

type ProtocolDraft = {
  id: number | null;
  name: string;
  category: ProtocolCategory;
  dosage: string;
  schedule: string;
  startDate: string;
  endDate: string;
  notes: string;
};

function emptyScaleDraft(today: string): ScaleDraft {
  return {
    date: today,
    weightKg: "",
    bodyFatPct: "",
    bodyWaterPct: "",
    muscleMassKg: "",
    musclePct: "",
    visceralFat: "",
    proteinPct: "",
    boneMassKg: "",
    bmrKcal: "",
    metabolicAge: "",
    bmi: "",
    subcutaneousFatPct: "",
    extraMetrics: {},
    source: "manual",
    notes: "",
  };
}

function emptyLabDraft(today: string): LabDraft {
  return {
    id: null,
    date: today,
    title: "",
    labName: "",
    summary: "",
    notes: "",
    source: "manual",
    markers: [],
  };
}

function emptyProtocolDraft(today: string): ProtocolDraft {
  return {
    id: null,
    name: "",
    category: "supplement",
    dosage: "",
    schedule: "",
    startDate: today,
    endDate: "",
    notes: "",
  };
}

function numStr(v: number | null | undefined): string {
  return v === null || v === undefined ? "" : String(v);
}

async function fileToPayload(file: File): Promise<{ fileBase64: string; mediaType: string }> {
  if (file.type === "application/pdf") {
    if (file.size > 7 * 1024 * 1024) {
      throw new Error("El PDF supera los 7 MB. Prueba a subir las páginas clave o pegar el texto.");
    }
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result ?? "");
        const idx = res.indexOf(",");
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error("No se pudo leer el PDF"));
      reader.readAsDataURL(file);
    });
    return { fileBase64: base64, mediaType: "application/pdf" };
  }
  const compressed = await compressMealImage(file, 1600, 0.85);
  return { fileBase64: compressed.base64, mediaType: compressed.mediaType };
}

export function HealthHistoryHub({
  today,
  aiConnected,
  bodyCompositions,
  labResults,
  protocols,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("scale");
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Báscula state
  const [scaleDraft, setScaleDraft] = useState<ScaleDraft>(() => emptyScaleDraft(today));
  const [scaleAiText, setScaleAiText] = useState("");
  const [scaleExtracting, setScaleExtracting] = useState(false);
  const [showScaleForm, setShowScaleForm] = useState(!aiConnected);

  // Analíticas state
  const [labDraft, setLabDraft] = useState<LabDraft>(() => emptyLabDraft(today));
  const [labAiText, setLabAiText] = useState("");
  const [labExtracting, setLabExtracting] = useState(false);
  const [showLabForm, setShowLabForm] = useState(!aiConnected);
  const [expandedLabId, setExpandedLabId] = useState<number | null>(labResults[0]?.id ?? null);

  // Protocolos state
  const [protocolDraft, setProtocolDraft] = useState<ProtocolDraft>(() => emptyProtocolDraft(today));

  const activeProtocols = protocols.filter((p) => !p.endDate);
  const pastProtocols = protocols.filter((p) => !!p.endDate);

  function showMsg(kind: "ok" | "error", text: string) {
    setFeedback({ kind, text });
  }

  /* ───────────── Extracción IA (Báscula) ───────────── */
  async function extractScale(file?: File | null, autoSave = false) {
    if (!file && !scaleAiText.trim()) {
      showMsg("error", "Sube una captura de la báscula o pega el texto primero.");
      return;
    }
    setScaleExtracting(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        kind: "scale",
        defaultDate: scaleDraft.date || today,
      };
      if (file) {
        const f = await fileToPayload(file);
        payload.fileBase64 = f.fileBase64;
        payload.mediaType = f.mediaType;
      }
      if (scaleAiText.trim()) payload.textInput = scaleAiText.trim();

      const res = await fetch("/api/ai/health/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudieron extraer los datos");
      const d = json.data ?? {};
      const nextDraft: ScaleDraft = {
        date: d.date || scaleDraft.date || today,
        weightKg: numStr(d.weightKg),
        bodyFatPct: numStr(d.bodyFatPct),
        bodyWaterPct: numStr(d.bodyWaterPct),
        muscleMassKg: numStr(d.muscleMassKg),
        musclePct: numStr(d.musclePct),
        visceralFat: numStr(d.visceralFat),
        proteinPct: numStr(d.proteinPct),
        boneMassKg: numStr(d.boneMassKg),
        bmrKcal: numStr(d.bmrKcal),
        metabolicAge: numStr(d.metabolicAge),
        bmi: numStr(d.bmi),
        subcutaneousFatPct: numStr(d.subcutaneousFatPct),
        extraMetrics: d.extraMetrics && typeof d.extraMetrics === "object" ? d.extraMetrics : {},
        source: d.source || "ai_photo",
        notes: d.notes ?? "",
      };

      if (autoSave) {
        const saved = await saveBodyCompositionLog({
          date: nextDraft.date,
          weightKg: nextDraft.weightKg,
          bodyFatPct: nextDraft.bodyFatPct,
          bodyWaterPct: nextDraft.bodyWaterPct,
          muscleMassKg: nextDraft.muscleMassKg,
          musclePct: nextDraft.musclePct,
          visceralFat: nextDraft.visceralFat,
          proteinPct: nextDraft.proteinPct,
          boneMassKg: nextDraft.boneMassKg,
          bmrKcal: nextDraft.bmrKcal,
          metabolicAge: nextDraft.metabolicAge,
          bmi: nextDraft.bmi,
          subcutaneousFatPct: nextDraft.subcutaneousFatPct,
          extraMetrics: nextDraft.extraMetrics,
          source: nextDraft.source,
          notes: nextDraft.notes,
        });
        if (!saved.ok) {
          setScaleDraft(nextDraft);
          setShowScaleForm(true);
          throw new Error(saved.error);
        }
        setScaleDraft(emptyScaleDraft(today));
        setScaleAiText("");
        setShowScaleForm(false);
        showMsg("ok", `Lectura del ${nextDraft.date} extraída y guardada automáticamente ✓`);
        router.refresh();
      } else {
        setScaleDraft(nextDraft);
        setScaleAiText("");
        setShowScaleForm(true);
        showMsg("ok", "Todos los campos rellenados automáticamente. Revisa y pulsa Guardar.");
      }
    } catch (err) {
      showMsg("error", err instanceof Error ? err.message : "Error al extraer datos");
    } finally {
      setScaleExtracting(false);
    }
  }

  function handleSaveScale(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveBodyCompositionLog({
        date: scaleDraft.date,
        weightKg: scaleDraft.weightKg,
        bodyFatPct: scaleDraft.bodyFatPct,
        bodyWaterPct: scaleDraft.bodyWaterPct,
        muscleMassKg: scaleDraft.muscleMassKg,
        musclePct: scaleDraft.musclePct,
        visceralFat: scaleDraft.visceralFat,
        proteinPct: scaleDraft.proteinPct,
        boneMassKg: scaleDraft.boneMassKg,
        bmrKcal: scaleDraft.bmrKcal,
        metabolicAge: scaleDraft.metabolicAge,
        bmi: scaleDraft.bmi,
        subcutaneousFatPct: scaleDraft.subcutaneousFatPct,
        extraMetrics: scaleDraft.extraMetrics,
        source: scaleDraft.source,
        notes: scaleDraft.notes,
      });
      if (!res.ok) {
        showMsg("error", res.error);
        return;
      }
      setScaleDraft(emptyScaleDraft(today));
      if (aiConnected) setShowScaleForm(false);
      showMsg("ok", "Lectura de báscula guardada y sincronizada con tu historial.");
      router.refresh();
    });
  }

  function loadScaleIntoForm(row: BodyCompositionRow) {
    setShowScaleForm(true);
    setScaleDraft({
      date: row.date,
      weightKg: numStr(row.weightKg),
      bodyFatPct: numStr(row.bodyFatPct),
      bodyWaterPct: numStr(row.bodyWaterPct),
      muscleMassKg: numStr(row.muscleMassKg),
      musclePct: numStr(row.musclePct),
      visceralFat: numStr(row.visceralFat),
      proteinPct: numStr(row.proteinPct),
      boneMassKg: numStr(row.boneMassKg),
      bmrKcal: numStr(row.bmrKcal),
      metabolicAge: numStr(row.metabolicAge),
      bmi: numStr(row.bmi),
      subcutaneousFatPct: numStr(row.subcutaneousFatPct),
      extraMetrics: row.extraMetrics ?? {},
      source: row.source,
      notes: row.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ───────────── Extracción IA (Analíticas) ───────────── */
  async function extractLab(file?: File | null, autoSave = false) {
    if (!file && !labAiText.trim()) {
      showMsg("error", "Sube un PDF/foto de la analítica o pega el texto primero.");
      return;
    }
    setLabExtracting(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        kind: "lab",
        defaultDate: labDraft.date || today,
      };
      if (file) {
        const f = await fileToPayload(file);
        payload.fileBase64 = f.fileBase64;
        payload.mediaType = f.mediaType;
      }
      if (labAiText.trim()) payload.textInput = labAiText.trim();

      const res = await fetch("/api/ai/health/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo leer la analítica");
      const d = json.data ?? {};
      const rawMarkers: LabMarkerEntry[] = Array.isArray(d.markers) ? d.markers : [];
      const markers: LabMarkerDraft[] = rawMarkers.map((m) => ({
        name: m.name ?? "",
        value: numStr(m.value),
        unit: m.unit ?? "",
        refMin: numStr(m.refMin),
        refMax: numStr(m.refMax),
        refText: m.refText ?? "",
        status: m.status ?? "unknown",
        category: m.category ?? "",
      }));
      const nextDraft: LabDraft = {
        id: null,
        date: d.date || labDraft.date || today,
        title: d.title || "Analítica",
        labName: d.labName ?? "",
        summary: d.summary ?? "",
        notes: d.notes ?? labDraft.notes ?? "",
        source: d.source || "ai_document",
        markers,
      };

      if (autoSave) {
        const saved = await saveLabResult({
          id: null,
          date: nextDraft.date,
          title: nextDraft.title,
          labName: nextDraft.labName,
          summary: nextDraft.summary,
          notes: nextDraft.notes,
          source: nextDraft.source,
          markers: rawMarkers,
        });
        if (!saved.ok) {
          setLabDraft(nextDraft);
          setShowLabForm(true);
          throw new Error(saved.error);
        }
        setLabDraft(emptyLabDraft(today));
        setLabAiText("");
        setShowLabForm(false);
        setExpandedLabId(saved.id);
        showMsg("ok", `Analítica "${nextDraft.title}" guardada automáticamente con ${rawMarkers.length} marcadores ✓`);
        router.refresh();
      } else {
        setLabDraft(nextDraft);
        setLabAiText("");
        setShowLabForm(true);
        showMsg("ok", `Rellenado automáticamente (${markers.length} marcadores, fecha, centro y notas). Revisa y pulsa Guardar.`);
      }
    } catch (err) {
      showMsg("error", err instanceof Error ? err.message : "Error al extraer analítica");
    } finally {
      setLabExtracting(false);
    }
  }

  function addEmptyMarker() {
    setLabDraft((prev) => ({
      ...prev,
      markers: [
        ...prev.markers,
        { name: "", value: "", unit: "", refMin: "", refMax: "", refText: "", status: "normal", category: "" },
      ],
    }));
  }

  function updateMarker(idx: number, patch: Partial<LabMarkerDraft>) {
    setLabDraft((prev) => ({
      ...prev,
      markers: prev.markers.map((m, i) => {
        if (i !== idx) return m;
        const next = { ...m, ...patch };
        const val = Number(next.value.replace(",", "."));
        const min = next.refMin.trim() ? Number(next.refMin.replace(",", ".")) : null;
        const max = next.refMax.trim() ? Number(next.refMax.replace(",", ".")) : null;
        if (Number.isFinite(val) && (min !== null || max !== null) && patch.status === undefined) {
          next.status = computeLabMarkerStatus(val, min, max, next.status);
        }
        return next;
      }),
    }));
  }

  function removeMarker(idx: number) {
    setLabDraft((prev) => ({
      ...prev,
      markers: prev.markers.filter((_, i) => i !== idx),
    }));
  }

  function handleSaveLab(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const parsedMarkers: LabMarkerEntry[] = labDraft.markers
      .filter((m) => m.name.trim() && m.value.trim())
      .map((m) => {
        const val = Number(m.value.replace(",", "."));
        const refMin = m.refMin.trim() ? Number(m.refMin.replace(",", ".")) : null;
        const refMax = m.refMax.trim() ? Number(m.refMax.replace(",", ".")) : null;
        return {
          name: m.name.trim(),
          value: val,
          unit: m.unit.trim(),
          refMin: Number.isFinite(refMin) ? refMin : null,
          refMax: Number.isFinite(refMax) ? refMax : null,
          refText: m.refText.trim() || null,
          status: m.status,
          category: m.category.trim() || null,
        };
      });

    startTransition(async () => {
      const res = await saveLabResult({
        id: labDraft.id,
        date: labDraft.date,
        title: labDraft.title,
        labName: labDraft.labName,
        summary: labDraft.summary,
        notes: labDraft.notes,
        source: labDraft.source,
        markers: parsedMarkers,
      });
      if (!res.ok) {
        showMsg("error", res.error);
        return;
      }
      setLabDraft(emptyLabDraft(today));
      if (aiConnected) setShowLabForm(false);
      setExpandedLabId(res.id);
      showMsg("ok", "Analítica guardada. El Coach IA ya puede cruzar estos valores.");
      router.refresh();
    });
  }

  function loadLabIntoForm(row: LabResultRow) {
    setShowLabForm(true);
    setLabDraft({
      id: row.id,
      date: row.date,
      title: row.title,
      labName: row.labName ?? "",
      summary: row.summary ?? "",
      notes: row.notes ?? "",
      source: row.source,
      markers: row.markers.map((m) => ({
        name: m.name,
        value: numStr(m.value),
        unit: m.unit,
        refMin: numStr(m.refMin),
        refMax: numStr(m.refMax),
        refText: m.refText ?? "",
        status: m.status,
        category: m.category ?? "",
      })),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ───────────── Protocolos ───────────── */
  function handleSaveProtocol(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveHealthProtocol({
        id: protocolDraft.id,
        name: protocolDraft.name,
        category: protocolDraft.category,
        dosage: protocolDraft.dosage,
        schedule: protocolDraft.schedule,
        startDate: protocolDraft.startDate,
        endDate: protocolDraft.endDate || null,
        notes: protocolDraft.notes,
      });
      if (!res.ok) {
        showMsg("error", res.error);
        return;
      }
      setProtocolDraft(emptyProtocolDraft(today));
      showMsg("ok", "Protocolo guardado.");
      router.refresh();
    });
  }

  function loadProtocolIntoForm(row: HealthProtocolRow) {
    setProtocolDraft({
      id: row.id,
      name: row.name,
      category: row.category,
      dosage: row.dosage ?? "",
      schedule: row.schedule ?? "",
      startDate: row.startDate,
      endDate: row.endDate ?? "",
      notes: row.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-4">
      {/* Pestañas */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-line bg-card p-1">
        {(
          [
            { id: "scale", label: "Báscula", emoji: "⚖️", count: bodyCompositions.length },
            { id: "labs", label: "Analíticas", emoji: "🩸", count: labResults.length },
            { id: "protocols", label: "Protocolos", emoji: "💊", count: activeProtocols.length },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setFeedback(null);
            }}
            className={cx(
              "flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm",
              tab === t.id ? "bg-accent text-accent-fg shadow-sm" : "text-muted hover:bg-card-2 hover:text-fg",
            )}
          >
            <span aria-hidden="true">{t.emoji}</span>
            <span>{t.label}</span>
            {t.count > 0 && (
              <span
                className={cx(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular",
                  tab === t.id ? "bg-black/15 text-accent-fg" : "bg-card-2 text-muted",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={cx(
            "rounded-xl border px-3.5 py-2.5 text-sm",
            feedback.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-danger/30 bg-danger/10 text-danger",
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* ───────────── TAB 1: BÁSCULA INTELIGENTE ───────────── */}
      {tab === "scale" && (
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Añadir lectura de báscula</h2>
                <p className="text-xs text-muted">
                  Sube una captura de tu app de báscula o rellena los valores a mano. Si incluyes peso, se sincroniza también con tu evolución de peso.
                </p>
              </div>
            </div>

            {aiConnected ? (
              <div className="space-y-3 rounded-xl border border-line bg-card-2/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110">
                    <span>{scaleExtracting ? "Leyendo captura…" : "📷 Subir captura o PDF"}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      disabled={scaleExtracting}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void extractScale(file, false);
                      }}
                    />
                  </label>
                  <span className="text-xs text-muted">o pega el texto de tu báscula y Gemini rellena todo:</span>
                </div>
                <textarea
                  rows={2}
                  value={scaleAiText}
                  onChange={(e) => setScaleAiText(e.target.value)}
                  placeholder="Ej. Peso 76.4 kg, grasa 16.8%, agua 59.2%, músculo 60.1 kg, visceral 7…"
                  className={cx(input, "h-auto py-2")}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={scaleExtracting || !scaleAiText.trim()}
                    onClick={() => void extractScale(null, true)}
                  >
                    {scaleExtracting ? "Extrayendo y guardando…" : "⚡ Extraer y guardar"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={scaleExtracting || !scaleAiText.trim()}
                    onClick={() => void extractScale(null, false)}
                  >
                    ✨ Rellenar para revisar
                  </Button>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-card-2/60 px-3 py-2 text-xs text-muted">
                💡 Si conectas tu clave gratuita de Gemini en{" "}
                <Link href="/perfil" className="font-semibold text-accent-text underline">
                  Perfil
                </Link>
                , podrás subir capturas de la báscula y rellenar todo automáticamente.
              </p>
            )}

            {aiConnected && (
              <button
                type="button"
                onClick={() => setShowScaleForm((v) => !v)}
                className="cursor-pointer text-xs font-medium text-muted underline decoration-line underline-offset-2 hover:text-fg"
              >
                {showScaleForm ? "Ocultar formulario manual" : "O rellenar / editar los campos manualmente"}
              </button>
            )}

            {showScaleForm && (
            <form onSubmit={handleSaveScale} className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className={label}>Fecha</label>
                  <input
                    type="date"
                    required
                    value={scaleDraft.date}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, date: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Peso (kg)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.05"
                    placeholder="76.4"
                    value={scaleDraft.weightKg}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, weightKg: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Grasa corporal (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    placeholder="16.8"
                    value={scaleDraft.bodyFatPct}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, bodyFatPct: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Agua / Humedad (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    placeholder="59.2"
                    value={scaleDraft.bodyWaterPct}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, bodyWaterPct: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Masa muscular (kg)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    placeholder="60.1"
                    value={scaleDraft.muscleMassKg}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, muscleMassKg: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Músculo (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    placeholder="45.0"
                    value={scaleDraft.musclePct}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, musclePct: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Grasa visceral</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    placeholder="7"
                    value={scaleDraft.visceralFat}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, visceralFat: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Proteína (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    placeholder="18.4"
                    value={scaleDraft.proteinPct}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, proteinPct: e.target.value })}
                    className={input}
                  />
                </div>
              </div>

              <details className="rounded-xl border border-line/70 px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-muted">
                  Más métricas (masa ósea, BMR, edad metabólica, IMC, grasa subcutánea)
                </summary>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className={label}>Masa ósea (kg)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.05"
                      value={scaleDraft.boneMassKg}
                      onChange={(e) => setScaleDraft({ ...scaleDraft, boneMassKg: e.target.value })}
                      className={input}
                    />
                  </div>
                  <div>
                    <label className={label}>Metabolismo basal (kcal)</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      step="1"
                      value={scaleDraft.bmrKcal}
                      onChange={(e) => setScaleDraft({ ...scaleDraft, bmrKcal: e.target.value })}
                      className={input}
                    />
                  </div>
                  <div>
                    <label className={label}>Edad metabólica</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      step="1"
                      value={scaleDraft.metabolicAge}
                      onChange={(e) => setScaleDraft({ ...scaleDraft, metabolicAge: e.target.value })}
                      className={input}
                    />
                  </div>
                  <div>
                    <label className={label}>IMC</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={scaleDraft.bmi}
                      onChange={(e) => setScaleDraft({ ...scaleDraft, bmi: e.target.value })}
                      className={input}
                    />
                  </div>
                  <div>
                    <label className={label}>Grasa subcutánea (%)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={scaleDraft.subcutaneousFatPct}
                      onChange={(e) => setScaleDraft({ ...scaleDraft, subcutaneousFatPct: e.target.value })}
                      className={input}
                    />
                  </div>
                </div>
              </details>

              {Object.keys(scaleDraft.extraMetrics).length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {Object.entries(scaleDraft.extraMetrics).map(([k, v]) => (
                    <Pill key={k}>
                      {k}: {String(v)}
                    </Pill>
                  ))}
                </div>
              )}

              <div>
                <label className={label}>Notas (opcional)</label>
                <input
                  type="text"
                  placeholder="Ej. En ayunas tras entrenar ayer, tomando creatina…"
                  value={scaleDraft.notes}
                  onChange={(e) => setScaleDraft({ ...scaleDraft, notes: e.target.value })}
                  className={input}
                />
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" disabled={pending}>
                  {pending ? "Guardando…" : "Guardar lectura"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setScaleDraft(emptyScaleDraft(today))}
                >
                  Limpiar
                </Button>
              </div>
            </form>
            )}
          </Card>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Histórico de báscula ({bodyCompositions.length})
            </h3>
            {bodyCompositions.length === 0 ? (
              <Empty title="Sin lecturas de báscula todavía">
                Sube una captura o añade tu primera medición para que el Coach vea tu grasa, agua y músculo.
              </Empty>
            ) : (
              bodyCompositions.map((row) => (
                <Card key={row.id} className="p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular">{row.date}</span>
                        {row.weightKg !== null && (
                          <span className="font-display text-base font-bold tabular text-accent-text">
                            {row.weightKg} kg
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {row.bodyFatPct !== null && <Pill>Grasa {row.bodyFatPct}%</Pill>}
                        {row.bodyWaterPct !== null && <Pill>💧 Agua {row.bodyWaterPct}%</Pill>}
                        {row.muscleMassKg !== null && <Pill>💪 Músculo {row.muscleMassKg} kg</Pill>}
                        {row.musclePct !== null && <Pill>Músculo {row.musclePct}%</Pill>}
                        {row.visceralFat !== null && <Pill>Visceral {row.visceralFat}</Pill>}
                        {row.proteinPct !== null && <Pill>Prot. {row.proteinPct}%</Pill>}
                        {row.bmrKcal !== null && <Pill>BMR {row.bmrKcal} kcal</Pill>}
                        {row.metabolicAge !== null && <Pill>Edad met. {row.metabolicAge}</Pill>}
                        {Object.entries(row.extraMetrics).map(([k, v]) => (
                          <Pill key={k}>
                            {k}: {String(v)}
                          </Pill>
                        ))}
                      </div>
                      {row.notes && <p className="text-xs text-muted">{row.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => loadScaleIntoForm(row)}>
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            await deleteBodyCompositionLog(row.id);
                            router.refresh();
                          });
                        }}
                      >
                        Borrar
                      </Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* ───────────── TAB 2: ANALÍTICAS ───────────── */}
      {tab === "labs" && (
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <div>
              <h2 className="font-semibold">
                {labDraft.id ? "Editar analítica" : "Añadir analítica de sangre / médica"}
              </h2>
              <p className="text-xs text-muted">
                Sube el PDF o captura de tu analítica (o pega el texto) para extraer los biomarcadores automáticamente y revisarlos antes de guardar.
              </p>
            </div>

            {aiConnected ? (
              <div className="space-y-3 rounded-xl border border-line bg-card-2/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110">
                    <span>{labExtracting ? "Analizando documento…" : "📄 Subir PDF o foto"}</span>
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      className="hidden"
                      disabled={labExtracting}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void extractLab(file, false);
                      }}
                    />
                  </label>
                  <span className="text-xs text-muted">o pega el informe completo y Gemini rellena fecha, centro, marcadores y notas:</span>
                </div>
                <textarea
                  rows={4}
                  value={labAiText}
                  onChange={(e) => setLabAiText(e.target.value)}
                  placeholder="Pega aquí tu analítica o resumen completo (tablas, valores, conclusiones, contexto…) y pulsa el botón de abajo."
                  className={cx(input, "h-auto py-2")}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={labExtracting || !labAiText.trim()}
                    onClick={() => void extractLab(null, true)}
                  >
                    {labExtracting ? "Extrayendo y guardando…" : "⚡ Extraer y guardar"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={labExtracting || !labAiText.trim()}
                    onClick={() => void extractLab(null, false)}
                  >
                    ✨ Rellenar para revisar
                  </Button>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-card-2/60 px-3 py-2 text-xs text-muted">
                💡 Conecta Gemini en{" "}
                <Link href="/perfil" className="font-semibold text-accent-text underline">
                  Perfil
                </Link>{" "}
                para importar analíticas en PDF o foto automáticamente.
              </p>
            )}

            {aiConnected && (
              <button
                type="button"
                onClick={() => setShowLabForm((v) => !v)}
                className="cursor-pointer text-xs font-medium text-muted underline decoration-line underline-offset-2 hover:text-fg"
              >
                {showLabForm ? "Ocultar formulario manual" : "O rellenar / editar los campos manualmente"}
              </button>
            )}

            {showLabForm && (
            <form onSubmit={handleSaveLab} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className={label}>Fecha</label>
                  <input
                    type="date"
                    required
                    value={labDraft.date}
                    onChange={(e) => setLabDraft({ ...labDraft, date: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Título</label>
                  <input
                    type="text"
                    required
                    placeholder="Analítica general"
                    value={labDraft.title}
                    onChange={(e) => setLabDraft({ ...labDraft, title: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Laboratorio / centro (opcional)</label>
                  <input
                    type="text"
                    placeholder="Quirónsalud, Synlab…"
                    value={labDraft.labName}
                    onChange={(e) => setLabDraft({ ...labDraft, labName: e.target.value })}
                    className={input}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className={label}>Biomarcadores ({labDraft.markers.length})</label>
                  <Button type="button" size="sm" variant="secondary" onClick={addEmptyMarker}>
                    + Añadir marcador
                  </Button>
                </div>

                {labDraft.markers.length > 0 && (
                  <div className="space-y-2">
                    {labDraft.markers.map((m, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-1.5 rounded-xl border border-line bg-card-2/40 p-2"
                      >
                        <input
                          type="text"
                          placeholder="Marcador (ej. Vitamina D)"
                          value={m.name}
                          onChange={(e) => updateMarker(idx, { name: e.target.value })}
                          className={cx(input, "col-span-12 h-9 sm:col-span-4")}
                        />
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          placeholder="Valor"
                          value={m.value}
                          onChange={(e) => updateMarker(idx, { value: e.target.value })}
                          className={cx(input, "col-span-4 h-9 sm:col-span-2")}
                        />
                        <input
                          type="text"
                          placeholder="Unidad"
                          value={m.unit}
                          onChange={(e) => updateMarker(idx, { unit: e.target.value })}
                          className={cx(input, "col-span-4 h-9 sm:col-span-2")}
                        />
                        <select
                          value={m.status}
                          onChange={(e) => updateMarker(idx, { status: e.target.value as LabMarkerStatus })}
                          className={cx(input, "col-span-4 h-9 px-2 sm:col-span-2")}
                        >
                          <option value="normal">Normal</option>
                          <option value="low">Bajo</option>
                          <option value="high">Alto</option>
                          <option value="unknown">Sin ref.</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Ref (ej. 30-100)"
                          value={m.refText}
                          onChange={(e) => updateMarker(idx, { refText: e.target.value })}
                          className={cx(input, "col-span-9 h-9 sm:col-span-1")}
                        />
                        <button
                          type="button"
                          onClick={() => removeMarker(idx)}
                          className="col-span-3 h-9 rounded-lg text-xs font-semibold text-danger hover:bg-danger/10 sm:col-span-1"
                          aria-label="Quitar marcador"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className={label}>Resumen (opcional)</label>
                <textarea
                  rows={2}
                  placeholder="Ej. Vitamina D ligeramente baja; perfil lipídico y renal bien"
                  value={labDraft.summary}
                  onChange={(e) => setLabDraft({ ...labDraft, summary: e.target.value })}
                  className={cx(input, "h-auto py-2")}
                />
              </div>

              <div>
                <label className={label}>Contexto / notas (opcional)</label>
                <textarea
                  rows={3}
                  placeholder="Ej. En ayunas de 12h, semana con creatina 5g/día y entreno fuerte el día previo"
                  value={labDraft.notes}
                  onChange={(e) => setLabDraft({ ...labDraft, notes: e.target.value })}
                  className={cx(input, "h-auto py-2")}
                />
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" disabled={pending}>
                  {pending ? "Guardando…" : labDraft.id ? "Actualizar analítica" : "Guardar analítica"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setLabDraft(emptyLabDraft(today))}>
                  Limpiar
                </Button>
              </div>
            </form>
            )}
          </Card>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Histórico de analíticas ({labResults.length})
            </h3>
            {labResults.length === 0 ? (
              <Empty title="Sin analíticas guardadas">
                Añade tu última analítica de sangre para que el Coach pueda cruzar biomarcadores con tu dieta, suplementos y rendimiento.
              </Empty>
            ) : (
              labResults.map((lab) => {
                const outOfRange = lab.markers.filter((m) => m.status === "low" || m.status === "high");
                const isOpen = expandedLabId === lab.id;
                return (
                  <Card key={lab.id} className="overflow-hidden">
                    <div className="flex flex-wrap items-start justify-between gap-2 p-3.5">
                      <button
                        type="button"
                        onClick={() => setExpandedLabId(isOpen ? null : lab.id)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{lab.title}</span>
                          <Pill>{lab.date}</Pill>
                          {lab.labName && <Pill>{lab.labName}</Pill>}
                          <Pill>{lab.markers.length} marcadores</Pill>
                          {outOfRange.length > 0 && (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                              {outOfRange.length} fuera de rango
                            </span>
                          )}
                        </div>
                        {lab.summary && <p className="mt-1 text-xs text-muted">{lab.summary}</p>}
                      </button>
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => loadLabIntoForm(lab)}>
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={pending}
                          onClick={() => {
                            startTransition(async () => {
                              await deleteLabResult(lab.id);
                              router.refresh();
                            });
                          }}
                        >
                          Borrar
                        </Button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-line bg-card-2/30 px-3.5 py-3">
                        {lab.notes && (
                          <p className="mb-2 text-xs text-muted">
                            <span className="font-semibold text-fg">Notas:</span> {lab.notes}
                          </p>
                        )}
                        {lab.markers.length > 0 && (
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {[...outOfRange, ...lab.markers.filter((m) => m.status !== "low" && m.status !== "high")].map(
                              (m, i) => {
                                const meta = LAB_MARKER_STATUS_META[m.status];
                                return (
                                  <div
                                    key={`${m.name}-${i}`}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-card px-3 py-2 text-xs"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate font-medium">{m.name}</p>
                                      {m.refText && <p className="text-[11px] text-muted">Ref: {m.refText}</p>}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                      <span className="font-semibold tabular">
                                        {m.value} {m.unit}
                                      </span>
                                      <span className={cx("rounded-full px-2 py-0.5 text-[10px] font-semibold", meta.badgeClass)}>
                                        {meta.label}
                                      </span>
                                    </div>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ───────────── TAB 3: PROTOCOLOS Y SUPLEMENTACIÓN ───────────── */}
      {tab === "protocols" && (
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <div>
              <h2 className="font-semibold">
                {protocolDraft.id ? "Editar protocolo" : "Añadir suplemento, ayuno o protocolo"}
              </h2>
              <p className="text-xs text-muted">
                Registra lo que haces por periodos (creatina, ayuno 16:8, vitamina D…) para que el Coach lo cruce con tus analíticas, báscula y rendimiento sin ficharlo cada día.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PROTOCOL_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() =>
                    setProtocolDraft({
                      id: null,
                      name: p.name,
                      category: p.category,
                      dosage: p.dosage,
                      schedule: p.schedule,
                      startDate: today,
                      endDate: "",
                      notes: "",
                    })
                  }
                  className="cursor-pointer rounded-full border border-line bg-card-2 px-2.5 py-1 text-xs font-medium text-fg transition hover:border-accent"
                >
                  {PROTOCOL_CATEGORIES[p.category].emoji} {p.name}
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveProtocol} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={label}>Nombre</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Creatina monohidrato, Ayuno 16:8…"
                    value={protocolDraft.name}
                    onChange={(e) => setProtocolDraft({ ...protocolDraft, name: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Categoría</label>
                  <select
                    value={protocolDraft.category}
                    onChange={(e) => setProtocolDraft({ ...protocolDraft, category: e.target.value as ProtocolCategory })}
                    className={input}
                  >
                    {PROTOCOL_CATEGORY_LIST.map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.emoji} {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>Dosis / formato (opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. 5 g, 16h ayuno / 8h ventana"
                    value={protocolDraft.dosage}
                    onChange={(e) => setProtocolDraft({ ...protocolDraft, dosage: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Frecuencia / momento (opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. Diario con comida, L-V"
                    value={protocolDraft.schedule}
                    onChange={(e) => setProtocolDraft({ ...protocolDraft, schedule: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Fecha inicio</label>
                  <input
                    type="date"
                    required
                    value={protocolDraft.startDate}
                    onChange={(e) => setProtocolDraft({ ...protocolDraft, startDate: e.target.value })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>Fecha fin (vacío = activo)</label>
                  <input
                    type="date"
                    value={protocolDraft.endDate}
                    onChange={(e) => setProtocolDraft({ ...protocolDraft, endDate: e.target.value })}
                    className={input}
                  />
                </div>
              </div>

              <div>
                <label className={label}>Notas (opcional)</label>
                <input
                  type="text"
                  placeholder="Ej. Primera comida a las 13:00, café solo por la mañana"
                  value={protocolDraft.notes}
                  onChange={(e) => setProtocolDraft({ ...protocolDraft, notes: e.target.value })}
                  className={input}
                />
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" disabled={pending}>
                  {pending ? "Guardando…" : protocolDraft.id ? "Actualizar protocolo" : "Guardar protocolo"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setProtocolDraft(emptyProtocolDraft(today))}
                >
                  Limpiar
                </Button>
              </div>
            </form>
          </Card>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Activos ahora ({activeProtocols.length})
            </h3>
            {activeProtocols.length === 0 ? (
              <Empty title="Sin protocolos activos">
                Añade si tomas creatina, haces ayuno intermitente o sigues algún suplemento para dar contexto al Coach.
              </Empty>
            ) : (
              activeProtocols.map((p) => {
                const cat = PROTOCOL_CATEGORIES[p.category];
                return (
                  <Card key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {cat.emoji} {p.name}
                        </span>
                        {p.dosage && <Pill>{p.dosage}</Pill>}
                        {p.schedule && <Pill>{p.schedule}</Pill>}
                      </div>
                      <p className="text-xs text-muted">
                        Activo desde {p.startDate}
                        {p.notes ? ` · ${p.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            await toggleHealthProtocolEnd(p.id, today);
                            router.refresh();
                          });
                        }}
                      >
                        Finalizar hoy
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => loadProtocolIntoForm(p)}>
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            await deleteHealthProtocol(p.id);
                            router.refresh();
                          });
                        }}
                      >
                        Borrar
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          {pastProtocols.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Histórico finalizado ({pastProtocols.length})
              </h3>
              {pastProtocols.map((p) => {
                const cat = PROTOCOL_CATEGORIES[p.category];
                return (
                  <Card key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5 opacity-80">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {cat.emoji} {p.name}
                        </span>
                        {p.dosage && <Pill>{p.dosage}</Pill>}
                      </div>
                      <p className="text-xs text-muted">
                        {p.startDate} → {p.endDate}
                        {p.notes ? ` · ${p.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            await toggleHealthProtocolEnd(p.id, null);
                            router.refresh();
                          });
                        }}
                      >
                        Reactivar
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            await deleteHealthProtocol(p.id);
                            router.refresh();
                          });
                        }}
                      >
                        Borrar
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
