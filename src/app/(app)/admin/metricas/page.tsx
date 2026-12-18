import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Card, PageHeader, Pill, Stat, cx } from "@/components/ui";
import { getDb } from "@/db";
import { isAdminEmail } from "@/lib/admin";
import { getAdminMetricsDb, type SegmentMetric } from "@/lib/admin-metrics";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Métricas de activación" };

function formatDuration(sec: number | null): string {
  if (sec === null) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short" }).format(new Date(iso));
}

function StatusPill({ status }: { status: "completed" | "skipped" | "legacy" | "pending" }) {
  const map = {
    completed: { label: "Plan creado", color: "#10b981" },
    skipped: { label: "Omitido", color: "#f59e0b" },
    pending: { label: "Pendiente", color: "#ef4444" },
    legacy: { label: "Previo", color: undefined },
  } as const;
  const meta = map[status];
  return <Pill color={meta.color}>{meta.label}</Pill>;
}

function SegmentCard({ title, rows }: { title: string; rows: SegmentMetric[] }) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-xs text-muted">Aún no hay usuarios con onboarding completado.</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map((row) => (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-fg">{row.label}</span>
                <span className="shrink-0 text-muted tabular">
                  <strong className="text-fg">{row.users}</strong> ({row.sharePct}%) · act.{" "}
                  <strong className="text-fg">{row.activationRatePct}%</strong>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-card-2">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.max(4, Math.min(100, row.sharePct))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

async function MetricsContent() {
  const user = await requireUser();
  if (!isAdminEmail(user.email)) notFound();
  await io();
  const db = await getDb();
  const m = await getAdminMetricsDb(db);

  return (
    <div className="space-y-5">
      {/* KPIs principales */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat
          label="Usuarios totales"
          value={m.totals.totalUsers}
          hint={`${m.totals.newCohortUsers} nuevos · ${m.totals.legacyUsers} previos`}
        />
        <Stat
          label="Onboarding completado"
          value={`${m.totals.onboardingCompletionRatePct}%`}
          hint={`${m.totals.onboardingCompleted} plan · ${m.totals.onboardingSkipped} omitido · ${m.totals.onboardingPending} pend.`}
        />
        <Stat
          label="Tiempo mediano"
          value={formatDuration(m.totals.medianOnboardingDurationSec)}
          hint="Duración del onboarding"
        />
        <Stat
          label="Activación D7"
          value={`${m.totals.activatedD7RatePct}%`}
          hint={`${m.totals.activatedD7Users} de ${m.totals.newCohortUsers} nuevos`}
        />
        <Stat
          label="1er entreno completado"
          value={`${m.totals.firstWorkoutRatePct}%`}
          hint={`${m.totals.firstWorkoutUsers} usuarios nuevos`}
        />
        <Stat
          label="Activos WAU / MAU"
          value={`${m.totals.wau7d} / ${m.totals.mau30d}`}
          hint={`${m.totals.workoutsCompleted30d} entrenos (30d)`}
        />
      </div>

      {/* Embudo paso a paso */}
      <Card className="p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">Embudo de onboarding y activación</h2>
          <span className="text-xs text-muted">Cohorte nueva ({m.totals.newCohortUsers} usuarios)</span>
        </div>
        <div className="space-y-2.5">
          {m.funnel.map((step) => (
            <div key={step.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-fg">{step.label}</span>
                <span className="text-muted tabular">
                  <strong className="text-fg">{step.users}</strong> ({step.rateFromStart}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-card-2">
                <div
                  className={cx(
                    "h-full rounded-full transition-all",
                    step.key === "first_workout" ? "bg-emerald-500" : "bg-accent",
                  )}
                  style={{ width: `${step.users > 0 ? Math.max(3, step.rateFromStart) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Segmentación por perfil */}
      <div className="grid gap-3 md:grid-cols-3">
        <SegmentCard title="Por objetivo" rows={m.byGoal} />
        <SegmentCard title="Por días de gym / sem" rows={m.byGymDays} />
        <SegmentCard title="Por nivel" rows={m.byExperience} />
      </div>

      {/* Rendimiento por plantilla */}
      <Card className="overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-semibold">Rendimiento por plantilla asignada</h2>
          <p className="text-xs text-muted">Qué combinaciones de split + objetivo + nivel convierten mejor a entrenos reales.</p>
        </div>
        {m.byTemplate.length === 0 ? (
          <p className="p-4 text-xs text-muted">Aún no se ha asignado ninguna plantilla.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-card-2/50 text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2.5">Plantilla</th>
                  <th className="px-3 py-2.5 text-right">Usuarios</th>
                  <th className="px-3 py-2.5 text-right">Cuota</th>
                  <th className="px-3 py-2.5 text-right">≥1 entreno</th>
                  <th className="px-4 py-2.5 text-right">Media entrenos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {m.byTemplate.map((t) => (
                  <tr key={t.key} className="hover:bg-card-2/30">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-fg">{t.label}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular">{t.users}</td>
                    <td className="px-3 py-2.5 text-right text-muted tabular">{t.sharePct}%</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular">{t.activationRatePct}%</td>
                    <td className="px-4 py-2.5 text-right text-muted tabular">{t.avgWorkoutsPerUser}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Uso de funciones últimos 30d */}
      <Card className="p-4">
        <h2 className="mb-3 font-semibold">Uso de funcionalidades (últimos 30 días)</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {m.featureUsage30d.map((f) => (
            <div key={f.key} className="rounded-xl border border-line bg-card-2/35 p-3">
              <p className="text-[11px] text-muted">{f.label}</p>
              <p className="mt-1 font-display text-xl font-bold tabular">{f.totalEvents30d}</p>
              <p className="mt-0.5 text-[11px] text-muted tabular">{f.uniqueUsers30d} usuarios únicos</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Últimos usuarios */}
      <Card className="overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-semibold">Últimos registros</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-card-2/50 text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-3 py-2.5">Alta</th>
                <th className="px-3 py-2.5">Onboarding</th>
                <th className="px-3 py-2.5">Perfil</th>
                <th className="px-3 py-2.5 text-right">Entrenos</th>
                <th className="px-4 py-2.5 text-right">Últ. uso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {m.recentUsers.map((u) => (
                <tr key={u.id} className="hover:bg-card-2/30">
                  <td className="px-4 py-2.5">
                    <span className="block font-semibold text-fg">{u.name}</span>
                    <span className="block text-[11px] text-muted">{u.email}</span>
                  </td>
                  <td className="px-3 py-2.5 text-muted tabular">{formatShortDate(u.createdAt)}</td>
                  <td className="px-3 py-2.5">
                    <StatusPill status={u.onboardingStatus} />
                  </td>
                  <td className="px-3 py-2.5 text-muted">
                    {u.goalType ? `${u.goalType}${u.gymDaysPerWeek ? ` · ${u.gymDaysPerWeek}d` : ""}` : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular">{u.workoutsCompleted}</td>
                  <td className="px-4 py-2.5 text-right text-muted tabular">{formatShortDate(u.lastActiveAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function AdminMetricsPage() {
  return (
    <div>
      <div className="mb-2">
        <BackLink href="/perfil" label="Perfil" />
      </div>
      <PageHeader
        title="Métricas de activación"
        subtitle="Embudo de onboarding, perfiles más frecuentes y retención real de usuarios."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-card-2" />}>
        <MetricsContent />
      </Suspense>
    </div>
  );
}
