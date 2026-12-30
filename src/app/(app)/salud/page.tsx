import type { Metadata } from "next";
import { HealthHistoryHub } from "@/components/HealthHistoryHub";
import { LinkButton, PageHeader } from "@/components/ui";
import { getUserAiPublicConfig } from "@/lib/ai/provider";
import { requireUser } from "@/lib/auth";
import { getHealthHistoryBundle } from "@/lib/health-history-db";
import { getToday } from "@/lib/today";

export const metadata: Metadata = { title: "Historial de salud" };

export default async function HealthHistoryPage() {
  const user = await requireUser();
  const [today, bundle, aiConfig] = await Promise.all([
    getToday(user.reminderTimeZone),
    getHealthHistoryBundle(user.id),
    getUserAiPublicConfig(user.id),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Historial de salud"
        subtitle="Báscula inteligente, analíticas y protocolos que nutren a tu Coach IA"
        action={
          <LinkButton href="/coach" variant="secondary" size="sm">
            Coach IA →
          </LinkButton>
        }
      />
      <HealthHistoryHub
        today={today}
        aiConnected={aiConfig.connected}
        bodyCompositions={bundle.bodyCompositions}
        labResults={bundle.labResults}
        protocols={bundle.protocols}
      />
    </div>
  );
}
