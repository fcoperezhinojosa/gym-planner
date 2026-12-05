import { Card } from "@/components/ui";

export default function CoachLoading() {
  return (
    <div className="space-y-4">
      <div className="h-14 animate-pulse rounded-2xl bg-card-2" />
      <div className="grid grid-cols-3 gap-2">
        <Card className="h-16 animate-pulse bg-card-2 p-3" />
        <Card className="h-16 animate-pulse bg-card-2 p-3" />
        <Card className="h-16 animate-pulse bg-card-2 p-3" />
      </div>
      <Card className="h-56 animate-pulse rounded-3xl bg-card-2 p-4" />
      <Card className="h-56 animate-pulse rounded-3xl bg-card-2 p-4" />
    </div>
  );
}
