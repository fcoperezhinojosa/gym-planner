import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivityForm } from "@/components/ActivityForm";
import { DeleteActivityButton } from "@/components/DeleteActivityButton";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listActivities } from "@/lib/data";
import { formatShort } from "@/lib/dates";
import { INTENSITIES, activityEmoji, activityLabel, type Intensity } from "@/lib/kcal";
import { getToday } from "@/lib/today";

export const metadata: Metadata = { title: "Actividades" };

async function ActivityFormCard({ bodyWeightKg, heightCm, timeZone }: { bodyWeightKg: number; heightCm: number | null; timeZone: string }) {
  const today = await getToday(timeZone);
  return (
    <Card className="p-4">
      <ActivityForm today={today} bodyWeightKg={bodyWeightKg} heightCm={heightCm} />
    </Card>
  );
}

export default async function ActivitiesPage() {
  const user = await requireUser();
  const list = await listActivities(user.id, 50);
  return (
    <div className="space-y-4">
      <PageHeader title="Actividades" subtitle="Gimnasio, pádel, caminar, elíptica… todo suma a tus kcal gastadas." />
      <Suspense fallback={<Card className="h-[196px] animate-pulse bg-card-2 p-4" />}>
        <ActivityFormCard bodyWeightKg={user.bodyWeightKg} heightCm={user.heightCm} timeZone={user.reminderTimeZone} />
      </Suspense>
      <ul className="space-y-2">
        {list.map((a) => (
          <li key={a.id}>
            <Card className="flex items-center gap-3 p-3">
              <span className="text-2xl">{activityEmoji(a.type)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{activityLabel(a.type)} · {formatShort(a.date)}</span>
                <span className="block text-xs text-muted">
                  {a.durationMin} min · {INTENSITIES[a.intensity as Intensity] ?? a.intensity} · {a.kcal} kcal{a.notes ? ` · ${a.notes}` : ""}
                </span>
              </span>
              <DeleteActivityButton id={a.id} label={activityLabel(a.type)} />
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
