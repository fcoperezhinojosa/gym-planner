import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { cacheTags } from "./cache-tags";
import {
  isProtocolCategory,
  type BodyCompositionRow,
  type HealthProtocolRow,
  type LabResultRow,
} from "./health-history";

export async function listBodyCompositionLogs(userId: number, limit = 30): Promise<BodyCompositionRow[]> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(cacheTags.health(userId));
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.bodyCompositionLogs)
    .where(eq(s.bodyCompositionLogs.userId, userId))
    .orderBy(desc(s.bodyCompositionLogs.date), desc(s.bodyCompositionLogs.id))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    weightKg: r.weightKg,
    bodyFatPct: r.bodyFatPct,
    muscleMassKg: r.muscleMassKg,
    musclePct: r.musclePct,
    bodyWaterPct: r.bodyWaterPct,
    visceralFat: r.visceralFat,
    boneMassKg: r.boneMassKg,
    bmrKcal: r.bmrKcal,
    metabolicAge: r.metabolicAge,
    bmi: r.bmi,
    proteinPct: r.proteinPct,
    subcutaneousFatPct: r.subcutaneousFatPct,
    extraMetrics: r.extraMetricsJson && typeof r.extraMetricsJson === "object" ? r.extraMetricsJson : {},
    source: r.source,
    notes: r.notes,
  }));
}

export async function listLabResults(userId: number, limit = 20): Promise<LabResultRow[]> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(cacheTags.health(userId));
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.labResults)
    .where(eq(s.labResults.userId, userId))
    .orderBy(desc(s.labResults.date), desc(s.labResults.id))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    title: r.title,
    labName: r.labName,
    markers: Array.isArray(r.markersJson) ? r.markersJson : [],
    summary: r.summary,
    notes: r.notes,
    source: r.source,
  }));
}

export async function listHealthProtocols(userId: number, limit = 50): Promise<HealthProtocolRow[]> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(cacheTags.health(userId));
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.healthProtocols)
    .where(eq(s.healthProtocols.userId, userId))
    .orderBy(desc(s.healthProtocols.startDate), desc(s.healthProtocols.id))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: isProtocolCategory(r.category) ? r.category : "other",
    dosage: r.dosage,
    schedule: r.schedule,
    startDate: r.startDate,
    endDate: r.endDate,
    notes: r.notes,
  }));
}

export async function getHealthHistoryBundle(userId: number) {
  const [bodyCompositions, labResults, protocols] = await Promise.all([
    listBodyCompositionLogs(userId, 30),
    listLabResults(userId, 20),
    listHealthProtocols(userId, 50),
  ]);
  return { bodyCompositions, labResults, protocols };
}
