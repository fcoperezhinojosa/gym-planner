import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarView } from "@/components/CalendarView";
import { requireUser } from "@/lib/auth";
import { getCalendar, listRoutineOptions } from "@/lib/data";
import { addDays, daysInMonth, isValidISODate, isoWeekday, startOfMonth } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { dayDone, dayUnwell, summarizeDays } from "@/lib/week";
import CalendarLoading from "./loading";

export const metadata: Metadata = { title: "Calendario" };

export default function CalendarPage({ searchParams }: PageProps<"/calendario">) {
  return (
    <Suspense fallback={<CalendarLoading />}>
      <CalendarContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CalendarContent({ searchParams }: Pick<PageProps<"/calendario">, "searchParams">) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  const today = await getToday(user.reminderTimeZone);
  const selected = isValidISODate(sp.d) ? sp.d : today;
  const month = isValidISODate(sp.m) ? startOfMonth(sp.m) : startOfMonth(selected);
  const moveParam = isValidISODate(sp.move) && sp.move >= today ? sp.move : null;
  const lead = isoWeekday(month) - 1;
  const gridStart = addDays(month, -lead);
  const cells = Math.ceil((lead + daysInMonth(month)) / 7) * 7;
  const [days, routineOptions] = await Promise.all([getCalendar(user.id, gridStart, cells), listRoutineOptions(user.id)]);
  const inMonth = days.filter((d) => d.date.startsWith(month.slice(0, 7)));
  const sum = summarizeDays(inMonth, today);

  let initialMoveSource = moveParam ? (days.find((d) => d.date === moveParam) ?? null) : null;
  if (moveParam && !initialMoveSource) {
    const [fetched] = await getCalendar(user.id, moveParam, 1);
    initialMoveSource = fetched ?? null;
  }
  if (initialMoveSource && (dayDone(initialMoveSource) || dayUnwell(initialMoveSource))) {
    initialMoveSource = null;
  }

  return (
    <CalendarView
      key={month}
      month={month}
      today={today}
      initialSelected={selected}
      initialMoveSource={initialMoveSource}
      days={days}
      routineOptions={routineOptions}
      summary={sum}
      bodyWeightKg={user.bodyWeightKg}
      heightCm={user.heightCm}
    />
  );
}
