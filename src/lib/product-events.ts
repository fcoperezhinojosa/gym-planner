import * as s from "../db/schema";
import type { DB } from "../db";

export type ProductEventName =
  | "onboarding_started"
  | "onboarding_step_completed"
  | "onboarding_completed"
  | "onboarding_skipped"
  | "workout_started"
  | "workout_completed"
  | "activity_logged"
  | "meal_logged"
  | "plan_saved"
  | "coach_message_sent";

const ALLOWED_EVENTS = new Set<string>([
  "onboarding_started",
  "onboarding_step_completed",
  "onboarding_completed",
  "onboarding_skipped",
  "workout_started",
  "workout_completed",
  "activity_logged",
  "meal_logged",
  "plan_saved",
  "coach_message_sent",
]);

export function isProductEventName(v: unknown): v is ProductEventName {
  return typeof v === "string" && ALLOWED_EVENTS.has(v);
}

export async function trackProductEventDb(
  db: DB,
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
