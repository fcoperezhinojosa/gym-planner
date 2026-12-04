import { handleSchedule } from "@vercel/schedules";
import { runDailyReminders, runWorkoutReminders } from "@/lib/push";

export const POST = handleSchedule(async (metadata) => {
  const now = new Date();
  const [daily, workout] = await Promise.all([
    runDailyReminders(now),
    runWorkoutReminders(now),
  ]);
  console.log(
    `[schedule:${metadata.name}] exec=${metadata.executionId} daily(checked=${daily.checked} notified=${daily.notified} skipped=${daily.skipped} failed=${daily.failed}) workout(checked=${workout.checked} notified=${workout.notified} skipped=${workout.skipped} failed=${workout.failed})`,
  );
});
