import { describe, expect, it } from "vitest";
import {
  computeLabMarkerStatus,
  formatHealthHistoryForCoach,
  sanitizeLabMarkers,
  sanitizeOptionalFloat,
  sanitizeOptionalInt,
} from "../src/lib/health-history";

describe("health-history helpers", () => {
  it("computes lab marker status from reference bounds", () => {
    expect(computeLabMarkerStatus(22, 30, 100)).toBe("low");
    expect(computeLabMarkerStatus(55, 30, 100)).toBe("normal");
    expect(computeLabMarkerStatus(120, 30, 100)).toBe("high");
    expect(computeLabMarkerStatus(180, null, 200)).toBe("normal");
    expect(computeLabMarkerStatus(215, null, 200)).toBe("high");
    expect(computeLabMarkerStatus(50, null, null, "unknown")).toBe("unknown");
  });

  it("sanitizes optional floats and ints safely", () => {
    expect(sanitizeOptionalFloat("76,45", 20, 350, 2)).toBe(76.45);
    expect(sanitizeOptionalFloat("999", 20, 350, 2)).toBeNull();
    expect(sanitizeOptionalFloat("", 20, 350, 2)).toBeNull();
    expect(sanitizeOptionalInt("1820.6", 600, 6000)).toBe(1821);
    expect(sanitizeOptionalInt("200", 600, 6000)).toBeNull();
  });

  it("sanitizes lab markers and recalculates status", () => {
    const markers = sanitizeLabMarkers([
      { name: "Vitamina D", value: "24,5", unit: "ng/mL", refMin: 30, refMax: 100, status: "normal" },
      { name: "Creatinina", value: 1.15, unit: "mg/dL", refMin: 0.7, refMax: 1.2, status: "unknown" },
      { name: "", value: 10, unit: "mg/dL" },
      { name: "Inválido", value: "abc", unit: "mg/dL" },
    ]);
    expect(markers).toHaveLength(2);
    expect(markers[0]).toMatchObject({
      name: "Vitamina D",
      value: 24.5,
      unit: "ng/mL",
      status: "low",
      refText: "30 - 100",
    });
    expect(markers[1]).toMatchObject({
      name: "Creatinina",
      value: 1.15,
      status: "normal",
    });
  });

  it("formats scale, protocols, and lab results for Coach prompt context", () => {
    const text = formatHealthHistoryForCoach({
      bodyCompositions: [
        {
          id: 2,
          date: "2026-12-28",
          weightKg: 76.8,
          bodyFatPct: 16.2,
          muscleMassKg: 60.5,
          musclePct: null,
          bodyWaterPct: 60.1,
          visceralFat: 7,
          boneMassKg: 3.1,
          bmrKcal: 1810,
          metabolicAge: 29,
          bmi: 23.7,
          proteinPct: 18.9,
          subcutaneousFatPct: null,
          extraMetrics: {},
          source: "ai_photo",
          notes: "En ayunas",
        },
        {
          id: 1,
          date: "2026-11-28",
          weightKg: 76.2,
          bodyFatPct: 17.0,
          muscleMassKg: 59.8,
          musclePct: null,
          bodyWaterPct: 58.6,
          visceralFat: 7,
          boneMassKg: 3.1,
          bmrKcal: 1795,
          metabolicAge: 30,
          bmi: 23.5,
          proteinPct: 18.4,
          subcutaneousFatPct: null,
          extraMetrics: {},
          source: "manual",
          notes: null,
        },
      ],
      protocols: [
        {
          id: 1,
          name: "Creatina monohidrato",
          category: "supplement",
          dosage: "5 g",
          schedule: "Diario",
          startDate: "2026-10-01",
          endDate: null,
          notes: null,
        },
        {
          id: 2,
          name: "Ayuno 16:8",
          category: "fasting",
          dosage: "16:8",
          schedule: "L-V",
          startDate: "2026-06-01",
          endDate: "2026-09-15",
          notes: null,
        },
      ],
      labResults: [
        {
          id: 1,
          date: "2026-12-10",
          title: "Analítica general",
          labName: "Quirónsalud",
          summary: "Vitamina D algo baja",
          notes: "En ayunas",
          source: "ai_document",
          markers: [
            {
              name: "Vitamina D (25-OH)",
              value: 24,
              unit: "ng/mL",
              refMin: 30,
              refMax: 100,
              refText: "30 - 100",
              status: "low",
              category: "vitaminas",
            },
            {
              name: "Creatinina",
              value: 1.18,
              unit: "mg/dL",
              refMin: 0.7,
              refMax: 1.2,
              refText: "0.7 - 1.2",
              status: "normal",
              category: "renal",
            },
          ],
        },
      ],
    });

    expect(text).toContain("Peso 76.8kg (+0.6kg)");
    expect(text).toContain("Grasa 16.2% (-0.8%)");
    expect(text).toContain("Agua/hidratación 60.1% (+1.5%)");
    expect(text).toContain("Protocolos y suplementación ACTIVOS: Creatina monohidrato");
    expect(text).toContain("Protocolos anteriores recientes: Ayuno 16:8");
    expect(text).toContain("Vitamina D (25-OH): 24 ng/mL ↓BAJO [ref 30 - 100]");
  });

  it("returns empty string when user has no health history yet", () => {
    expect(
      formatHealthHistoryForCoach({ bodyCompositions: [], labResults: [], protocols: [] }),
    ).toBe("");
  });
});
