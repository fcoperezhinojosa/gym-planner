import * as s from "../db/schema";
import type { DB } from "../db";

const PRODUCT_EVENTS = [
  "onboarding_started",
  "onboarding_step_completed",
  "onboarding_completed",
  "onboarding_skipped",
  "plan_regenerated",
  "workout_started",
  "workout_completed",
  "activity_logged",
  "meal_logged",
  "plan_saved",
  "coach_message_sent",
] as const;

export type ProductEventName = (typeof PRODUCT_EVENTS)[number];

const ALLOWED_EVENTS = new Set<string>(PRODUCT_EVENTS);

export function isProductEventName(v: unknown): v is ProductEventName {
  return typeof v === "string" && ALLOWED_EVENTS.has(v);
}

/** Acepta la conexión o una transacción (`db.transaction(async (tx) => …)`). */
export async function trackProductEventDb(
  db: Pick<DB, "insert">,
  userId: number,
  event: ProductEventName,
  props: Record<string, unknown> = {},
): Promise<void> {
  await db.insert(s.productEvents).values({
    userId,
    event,
    propsJson: props,
  });
}

/**
 * Registra un evento de producto en BD sin lanzar errores que bloqueen al usuario.
 */
export async function trackProductEvent(
  userId: number,
  event: ProductEventName,
  props: Record<string, unknown> = {},
): Promise<void> {
  try {
    const { getDb } = await import("../db");
    const db = await getDb();
    await trackProductEventDb(db, userId, event, props);
  } catch (err) {
    console.warn("[product-events] failed to track", event, err);
  }
}
