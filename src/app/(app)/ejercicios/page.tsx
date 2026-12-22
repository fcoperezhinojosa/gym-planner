import type { Metadata } from "next";
import { Suspense } from "react";
import { ExercisesCatalog } from "@/components/ExercisesCatalog";
import { requireUser } from "@/lib/auth";
import { listExercisesLite } from "@/lib/data";
import { EXERCISES_PAGE_SIZE } from "@/lib/labels";
import ExercisesLoading from "./loading";

export const metadata: Metadata = { title: "Ejercicios" };

export default async function ExercisesPage() {
  const user = await requireUser();
  const all = await listExercisesLite(user.id);

  return (
    <Suspense fallback={<ExercisesLoading />}>
      <ExercisesCatalog initial={all.slice(0, EXERCISES_PAGE_SIZE)} total={all.length} />
    </Suspense>
  );
}
