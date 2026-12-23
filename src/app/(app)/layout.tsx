import { Suspense } from "react";
import { AppUpdateBanner } from "@/components/AppUpdateBanner";
import { Nav } from "@/components/Nav";
import { NativeDailyReminderAutoSync, NativeDailyReminderBridge } from "@/components/NativeDailyReminderBridge";
import { SessionBootOverlay } from "@/components/SessionBootOverlay";
import { getCurrentUser } from "@/lib/auth";
import { getUpcomingPlanSlots } from "@/lib/data";
import { getToday } from "@/lib/today";

async function NativeDailyReminderSyncServer() {
  const user = await getCurrentUser();
  if (!user) return null;

  let upcomingSlots;
  if (user.workoutReminderEnabled) {
    const today = await getToday(user.reminderTimeZone);
    upcomingSlots = await getUpcomingPlanSlots(user.id, today, 14);
  }

  return (
    <NativeDailyReminderAutoSync
      enabled={user.reminderEnabled}
      hour={user.reminderHour}
      workout={{
        userId: user.id,
        enabled: user.workoutReminderEnabled,
        hour: user.workoutReminderHour,
        minute: user.workoutReminderMinute,
        tone: user.workoutReminderTone,
        upcomingSlots,
      }}
    />
  );
}

async function NavWithUser() {
  const user = await getCurrentUser();
  return <Nav userName={user?.name} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh md:pl-56">
      <SessionBootOverlay />
      <Suspense fallback={null}>
        <NativeDailyReminderBridge />
        <NativeDailyReminderSyncServer />
      </Suspense>
      <Suspense fallback={<div className="h-12 md:h-16" />}>
        <NavWithUser />
      </Suspense>
      <AppUpdateBanner />
      <main className="mx-auto w-full max-w-3xl px-4 pb-[calc(4.75rem+env(safe-area-inset-bottom))] pt-3 md:px-8 md:pb-12 md:pt-4">{children}</main>
    </div>
  );
}
