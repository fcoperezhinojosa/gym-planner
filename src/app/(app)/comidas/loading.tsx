import { Card } from "@/components/ui";

export default function MealsLoading() {
  return (
    <div className="space-y-4">
      <div className="h-14 animate-pulse rounded-2xl bg-card-2" />
      <Card className="h-48 animate-pulse rounded-3xl bg-card-2 p-4" />
      <Card className="h-52 animate-pulse rounded-3xl bg-card-2 p-4" />
    </div>
  );
}
