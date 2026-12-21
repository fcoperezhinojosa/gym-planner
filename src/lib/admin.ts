/**
 * Acceso a /admin/metricas por id de usuario (ADMIN_USER_IDS="1,4").
 * No se usa el email porque el registro no verifica que la cuenta sea suya:
 * cualquiera podría registrarse con un email de admin que aún no tenga cuenta.
 */
export function parseAdminUserIds(raw: string | undefined = process.env.ADMIN_USER_IDS): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
}

export function isAdminUser(userId: number | null | undefined, rawEnv?: string): boolean {
  if (!userId) return false;
  return parseAdminUserIds(rawEnv).includes(userId);
}
