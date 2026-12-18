import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { requireUser } from "@/lib/auth";
import { getLatestOnboardingAnswers, getUserGoals, getUserOnboarding } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { isSex } from "@/lib/energy";
import { isGoalType } from "@/lib/goals";
import { defaultWeekdaysForGymDays, isExperienceLevel } from "@/lib/onboarding-templates";

export const metadata: Metadata = { title: "Crea tu plan" };

async function OnboardingContent() {
  const user = await requireUser();
  await io();
  const [existing, latestAnswers, goalRow] = await Promise.all([
    getUserOnboarding(user.id),
    getLatestOnboardingAnswers(user.id),
    getUserGoals(user.id),
  ]);
  // Si ya regeneró su plan, se parte de esas respuestas y no de las del primer onboarding.
  const answers = latestAnswers ?? existing;
  const currentYear = Number(todayISO(new Date(), user.reminderTimeZone).slice(0, 4)) || new Date().getFullYear();

  const initialGoal = answers && isGoalType(answers.goalType)
    ? answers.goalType
    : goalRow && isGoalType(goalRow.goalType)
      ? goalRow.goalType
      : "recomp";

  const initialGymDays = answers?.gymDaysPerWeek && answers.gymDaysPerWeek >= 2 && answers.gymDaysPerWeek <= 6
    ? answers.gymDaysPerWeek
    : 3;

  return (
    <OnboardingWizard
      userName={user.name}
      currentYear={currentYear}
      isReturning={Boolean(existing)}
      initial={{
        goalType: initialGoal,
        experienceLevel: answers && isExperienceLevel(answers.experienceLevel) ? answers.experienceLevel : "beginner",
        gymDaysPerWeek: initialGymDays,
        selectedWeekdays:
          answers?.selectedWeekdays?.length === initialGymDays
            ? answers.selectedWeekdays
            : defaultWeekdaysForGymDays(initialGymDays),
        extraActivityDaysPerWeek: answers?.extraActivityDaysPerWeek ?? 0,
        extraActivityType: answers?.extraActivityType ?? null,
        sex: isSex(user.sex) ? user.sex : null,
        birthYear: user.birthYear,
        heightCm: user.heightCm,
        bodyWeightKg: user.bodyWeightKg,
      }}
    />
  );
}

export default function OnboardingPage() {
  return (
    <main className="min-h-dvh bg-bg">
      <Suspense
        fallback={
          <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-10">
            <div className="h-2 w-full animate-pulse rounded-full bg-card-2" />
            <div className="h-10 w-2/3 animate-pulse rounded-xl bg-card-2" />
            <div className="h-64 w-full animate-pulse rounded-2xl bg-card-2" />
          </div>
        }
      >
        <OnboardingContent />
      </Suspense>
    </main>
  );
}
