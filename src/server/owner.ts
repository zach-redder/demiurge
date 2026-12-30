/** The one rule about who gets in. No owner set means nobody does. */
export function isOwnerEmail(email: string | null | undefined, owner: string | undefined) {
  const allowed = owner?.trim().toLowerCase();
  return Boolean(allowed) && email?.trim().toLowerCase() === allowed;
}
