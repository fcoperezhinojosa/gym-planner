"use client";

import { useEffect } from "react";
import { Button, Empty, LinkButton } from "./ui";

/** Pantalla común de los `error.tsx`: mantiene la app utilizable cuando algo falla. */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Empty title="Algo ha fallado">
      <p>No hemos podido cargar esta pantalla. Revisa la conexión e inténtalo de nuevo.</p>
      <div className="mt-4 flex justify-center gap-2">
        <Button type="button" onClick={() => retry()}>
          Reintentar
        </Button>
        <LinkButton href="/" variant="secondary">
          Ir al inicio
        </LinkButton>
      </div>
    </Empty>
  );
}
