import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { MealsTracker } from "@/components/MealsTracker";
import { PageHeader } from "@/components/ui";
import { getUserAiPublicConfig } from "@/lib/ai/provider";
import { requireUser } from "@/lib/auth";
import { getEnergyDays, getUserGoals, listFavoriteMeals, listMealsForDate } from "@/lib/data";
import { addDays, isValidISODate, isoWeekday, todayISO } from "@/lib/dates";
import { computeNutritionTargets, isGoalType } from "@/lib/goals";
import { MONTHS, WEEKDAYS } from "@/lib/labels";
import MealsLoading from "./loading";

export const metadata: Metadata = { title: "Comidas" };

async function MealsContent({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const user = await requireUser();
  await io();
  const params = await searchParams;
  const today = todayISO(new Date(), user.reminderTimeZone);
  const selectedDate = params.d && isValidISODate(params.d) && params.d <= today ? params.d : today;

  const [meals, favorites, goalRow, aiConfig, recentEnergy] = await Promise.all([
    listMealsForDate(user.id, selectedDate),
    listFavoriteMeals(user.id, 20),
    getUserGoals(user.id),
    getUserAiPublicConfig(user.id),
    getEnergyDays(user.id, addDays(selectedDate, -13), 14),
  ]);

  const avgExerciseKcal =
    recentEnergy.length > 0
      ? recentEnergy.reduce((acc, d) => acc + d.gym + d.other, 0) / recentEnergy.length
      : 220;

  const age = user.birthYear ? Number(today.slice(0, 4)) - user.birthYear : null;
  const targets = computeNutritionTargets({
    sex: user.sex,
    age,
    heightCm: user.heightCm,
    weightKg: user.bodyWeightKg,
    avgExerciseKcalPerDay: avgExerciseKcal,
    goal: goalRow
      ? {
          ...goalRow,
          goalType: isGoalType(goalRow.goalType) ? goalRow.goalType : "recomp",
        }
      : null,
  });

  const dayEnergy = recentEnergy.find((d) => d.date === selectedDate) ?? { gym: 0, other: 0 };
  const exerciseTodayKcal = dayEnergy.gym + dayEnergy.other;
  const burnedTodayKcal = targets.baseKcal + exerciseTodayKcal;

  const [, m, d] = selectedDate.split("-").map(Number);
  const wd = isoWeekday(selectedDate) - 1;
  const dateLabel = `${WEEKDAYS[wd]}, ${d} de ${MONTHS[m - 1].toLowerCase()}`;
  const prevDate = addDays(selectedDate, -1);
  const nextDate = selectedDate < today ? addDays(selectedDate, 1) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Comidas"
        subtitle={dateLabel}
        action={
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Link
              href={`/comidas?d=${prevDate}`}
              className="flex h-9 items-center rounded-xl border border-line bg-card px-2.5 text-muted hover:text-fg"
            >
              ← Ayer
            </Link>
            {nextDate && (
              <Link
                href={nextDate === today ? "/comidas" : `/comidas?d=${nextDate}`}
                className="flex h-9 items-center rounded-xl border border-line bg-card px-2.5 text-accent-text"
              >
                {nextDate === today ? "Hoy" : "Sig. →"}
              </Link>
            )}
          </div>
        }
      />

      <MealsTracker
        date={selectedDate}
        isToday={selectedDate === today}
        aiConnected={aiConfig.connected}
        meals={meals}
        favorites={favorites}
        targets={targets}
        burnedTodayKcal={burnedTodayKcal}
        exerciseTodayKcal={exerciseTodayKcal}
      />
    </div>
  );
}

export default function MealsPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  return (
    <Suspense fallback={<MealsLoading />}>
      <MealsContent searchParams={searchParams} />
    </Suspense>
  );
}
