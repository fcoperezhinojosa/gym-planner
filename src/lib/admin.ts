export function parseAdminEmails(raw: string | undefined = process.env.ADMIN_EMAILS): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined, rawEnv?: string): boolean {
  if (!email) return false;
  const admins = parseAdminEmails(rawEnv);
  if (admins.length === 0) return false;
  return admins.includes(email.trim().toLowerCase());
}
