import type { Metadata } from "next";
import type { UIMessage } from "ai";
import { Suspense } from "react";
import Link from "next/link";
import { CoachHub } from "@/components/CoachHub";
import { PageHeader } from "@/components/ui";
import { getUserAiPublicConfig } from "@/lib/ai/provider";
import { requireUser } from "@/lib/auth";
import { buildAthleteSnapshot, getLatestCoachConversation, listStoredCoachInsights } from "@/lib/coach-snapshot";
import { getToday } from "@/lib/today";
import CoachLoading from "./loading";

export const metadata: Metadata = { title: "Coach" };

async function CoachContent({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const today = await getToday(user.reminderTimeZone);

  const [aiConfig, snapshot, storedAiInsights, conv] = await Promise.all([
    getUserAiPublicConfig(user.id),
    buildAthleteSnapshot(user, today),
    listStoredCoachInsights(user.id),
    getLatestCoachConversation(user.id),
  ]);

  const combinedInsights = storedAiInsights.length > 0 ? storedAiInsights : snapshot.deterministicInsights;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Coach"
        subtitle="Guía personalizada sobre tu entrenamiento, RIR y nutrición"
        action={
          <Link href="/perfil" className="text-xs font-semibold text-accent-text hover:underline">
            Objetivos →
          </Link>
        }
      />

      <CoachHub
        aiConnected={aiConfig.connected}
        modelId={aiConfig.model}
        initialInsights={combinedInsights}
        initialMessages={conv.messages as UIMessage[]}
        initialPrompt={typeof params.q === "string" ? params.q : null}
        quickStats={{
          goalLabel: snapshot.targets.goalLabel,
          cardioMinThisWeek: snapshot.training.cardioMinThisWeek,
          targetCardioMin: snapshot.targets.cardioMinPerWeek,
          todayProteinG: snapshot.nutrition.todayProteinG,
          targetProteinG: snapshot.targets.proteinG,
        }}
      />
    </div>
  );
}

export default function CoachPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  return (
    <Suspense fallback={<CoachLoading />}>
      <CoachContent searchParams={searchParams} />
    </Suspense>
  );
}
