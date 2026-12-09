/** A link to chat, when the contact is a phone; 10 digits are from Mexico */
export function whatsappUrl(
  contact: string | null | undefined,
  message?: string,
): string | null {
  const text = contact?.trim() ?? "";
  const digits = text.replace(/\D/g, "");

  if (!/^\+?[\d\s()-]+$/.test(text) || digits.length < 10) {
    return null;
  }

  const url = `https://wa.me/${digits.length === 10 ? "52" : ""}${digits}`;

  return message ? `${url}?text=${encodeURIComponent(message)}` : url;
}

/** The messages already say "la liga": a name that starts so would repeat it */
export function leagueShortName(name: string | undefined): string {
  return (name ?? "").replace(/^liga\s+/i, "");
}

/** "A y B", or "A, B y 3 más" */
export function namedTournaments(names: string[]): string {
  const [first, second, ...rest] = names;

  return rest.length
    ? `${first}, ${second} y ${rest.length} más`
    : `${first} y ${second}`;
}
