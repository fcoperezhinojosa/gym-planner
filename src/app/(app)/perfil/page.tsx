import type { Metadata } from "next";
import { Suspense } from "react";
import { cacheLife, io } from "next/cache";
import Link from "next/link";
import { headers } from "next/headers";
import { logout } from "@/app/actions";
import { ApiTokens } from "@/components/ApiTokens";
import { AppVersionCard } from "@/components/AppVersionCard";
import { GeminiConfigCard } from "@/components/GeminiConfigCard";
import { GoalsCard } from "@/components/GoalsCard";
import { NativeRestTimerCard } from "@/components/NativeRestTimerCard";
import { NotificationsCard } from "@/components/NotificationsCard";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ProfileForm } from "@/components/ProfileForm";
import { Button, Card, PageHeader } from "@/components/ui";
import { getUserAiPublicConfig } from "@/lib/ai/provider";
import { isAdminEmail } from "@/lib/admin";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { getUpcomingPlanSlots, getUserGoals, listApiTokens, listBodyWeightLogs } from "@/lib/data";
import { isGoalType } from "@/lib/goals";
import { todayISO } from "@/lib/dates";
import { getVapidPublicKey } from "@/lib/push";

export const metadata: Metadata = { title: "Perfil" };

const LINKS = [
  { href: "/rutinas", label: "Rutinas", desc: "Tus plantillas de gimnasio y series", emoji: "🏋️" },
  { href: "/plan", label: "Plan semanal", desc: "Qué toca cada día y rotación A/B", emoji: "🗓️" },
  { href: "/ejercicios", label: "Ejercicios", desc: "Catálogo con imágenes y tu progresión", emoji: "💪" },
  { href: "/actividades", label: "Actividades", desc: "Gimnasio, pádel, caminar, elíptica…", emoji: "🏃" },
  { href: "/cierre", label: "Cierre del día", desc: "Resumen rápido de actividad y kcal de hoy", emoji: "✅" },
];

async function getRequestBaseUrl() {
  "use cache: private";
  cacheLife({ stale: 300 });
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`.replace(/\/$/, "");
}

async function NotificationsSection({ user }: { user: CurrentUser }) {
  await io();
  const today = todayISO(new Date(), user.reminderTimeZone);
  const upcomingSlots = await getUpcomingPlanSlots(user.id, today, 14);
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Notificaciones</h2>
      <NotificationsCard
        userId={user.id}
        reminderEnabled={user.reminderEnabled}
        reminderHour={user.reminderHour}
        reminderTimeZone={user.reminderTimeZone}
        workoutReminderEnabled={user.workoutReminderEnabled}
        workoutReminderHour={user.workoutReminderHour}
        workoutReminderMinute={user.workoutReminderMinute}
        workoutReminderTone={user.workoutReminderTone}
        upcomingSlots={upcomingSlots}
        vapidPublicKey={getVapidPublicKey()}
      />
    </Card>
  );
}

async function ApiTokensSection({ userId }: { userId: number }) {
  const [tokens, baseUrl] = await Promise.all([listApiTokens(userId), getRequestBaseUrl()]);
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Acceso para IAs</h2>
      <ApiTokens baseUrl={baseUrl} tokens={tokens} />
    </Card>
  );
}

async function GoalsAndAiSection({ user }: { user: CurrentUser }) {
  await io();
  const today = todayISO(new Date(), user.reminderTimeZone);
  const [goalRow, weightLogs, aiConfig] = await Promise.all([
    getUserGoals(user.id),
    listBodyWeightLogs(user.id, 14),
    getUserAiPublicConfig(user.id),
  ]);
  const initialGoal = goalRow
    ? {
        ...goalRow,
        goalType: isGoalType(goalRow.goalType) ? goalRow.goalType : ("recomp" as const),
      }
    : null;

  return (
    <>
      <Card className="p-4">
        <h2 className="mb-3 font-semibold">Inteligencia Artificial (Coach y Comidas)</h2>
        <GeminiConfigCard config={aiConfig} />
      </Card>
      <Card className="p-4">
        <h2 className="mb-3 font-semibold">Objetivos y peso</h2>
        <GoalsCard
          user={{
            bodyWeightKg: user.bodyWeightKg,
            sex: user.sex,
            birthYear: user.birthYear,
            heightCm: user.heightCm,
          }}
          initialGoal={initialGoal}
          weightLogs={weightLogs}
          today={today}
        />
      </Card>
    </>
  );
}

export default async function ProfilePage() {
  const user = await requireUser();
  const isAdmin = isAdminEmail(user.email);
  const firstWord = user.name.trim().split(/\s+/)[0] || user.name;
  const links = isAdmin
    ? [
        ...LINKS,
        {
          href: "/admin/metricas",
          label: "Métricas de activación",
          desc: "Embudo de onboarding, perfiles y uso",
          emoji: "📊",
        },
      ]
    : LINKS;
  return (
    <div className="space-y-4">
      <PageHeader title={firstWord} subtitle={user.email} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>
              <Card className="flex items-center gap-3 p-3.5 transition hover:border-accent">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card-2 text-lg" aria-hidden="true">
                  {l.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{l.label}</span>
                  <span className="block truncate text-xs text-muted">{l.desc}</span>
                </span>
                <span className="text-muted">→</span>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <Suspense fallback={<Card className="h-56 animate-pulse bg-card-2 p-4" />}>
        <GoalsAndAiSection user={user} />
      </Suspense>
      <NativeRestTimerCard />
      <Suspense fallback={<Card className="h-64 animate-pulse bg-card-2 p-4" />}>
        <NotificationsSection user={user} />
      </Suspense>
      <Card className="p-4">
        <h2 className="mb-3 font-semibold">Perfil</h2>
        <ProfileForm
          name={user.name}
          weight={user.bodyWeightKg}
          sex={user.sex}
          birthYear={user.birthYear}
          heightCm={user.heightCm}
          dailyIntakeKcal={user.dailyIntakeKcal}
          defaultRestSeconds={user.defaultRestSeconds}
        />
      </Card>
      <Card className="p-4 md:hidden">
        <h2 className="mb-3 font-semibold">Apariencia</h2>
        <ThemeToggle />
      </Card>
      <Suspense fallback={<Card className="h-40 animate-pulse bg-card-2 p-4" />}>
        <ApiTokensSection userId={user.id} />
      </Suspense>
      <AppVersionCard />
      <form action={logout}>
        <Button variant="secondary" className="w-full">Cerrar sesión</Button>
      </form>
    </div>
  );
}
