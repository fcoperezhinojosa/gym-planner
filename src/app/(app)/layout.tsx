import { Suspense } from "react";
import { Nav } from "@/components/Nav";
import { NativeDailyReminderAutoSync, NativeDailyReminderBridge } from "@/components/NativeDailyReminderBridge";
import { SessionBootOverlay } from "@/components/SessionBootOverlay";
import { getCurrentUser } from "@/lib/auth";

async function NativeDailyReminderSyncServer() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <NativeDailyReminderAutoSync enabled={user.reminderEnabled} hour={user.reminderHour} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh md:pl-56">
      <SessionBootOverlay />
      <Suspense fallback={null}>
        <NativeDailyReminderBridge />
        <NativeDailyReminderSyncServer />
      </Suspense>
      <Suspense>
        <Nav />
      </Suspense>
      <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-6 md:px-8 md:pb-12 md:pt-10">{children}</main>
    </div>
  );
}
