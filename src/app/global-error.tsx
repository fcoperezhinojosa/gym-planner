"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

/** Sustituye al layout raíz cuando es él quien falla, por eso lleva su propio html y body. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es">
      <body>
        <title>Error · Gym Planner</title>
        <main className="mx-auto max-w-xl px-4 py-16">
          <ErrorScreen error={error} retry={retry} />
        </main>
      </body>
    </html>
  );
}
