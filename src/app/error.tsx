"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <ErrorScreen error={error} retry={retry} />
    </main>
  );
}
