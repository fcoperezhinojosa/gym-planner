"use client";

import { useFormStatus } from "react-dom";
import { logout } from "@/app/actions";
import { clearDeviceUserData } from "@/lib/logout-cleanup";
import { toast } from "./Toast";
import { Button } from "./ui";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button variant="secondary" className="w-full" disabled={pending}>
      {pending ? "Cerrando sesión…" : "Cerrar sesión"}
    </Button>
  );
}

export function LogoutButton() {
  return (
    <form
      action={async () => {
        // Sin red no se puede cerrar la sesión: mejor no dejar al usuario dentro y sin avisos.
        if (!navigator.onLine) {
          toast("Necesitas conexión para cerrar sesión", "danger");
          return;
        }
        await clearDeviceUserData();
        await logout();
      }}
    >
      <Submit />
    </form>
  );
}
