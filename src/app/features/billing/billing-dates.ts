const MONTH_NAME = new Intl.DateTimeFormat("es-MX", {
  month: "long",
  year: "numeric",
});

const pad = (value: number) => String(value).padStart(2, "0");

/** The Y-m of a date */
export function monthOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** The Y-m `offset` months away */
export function shiftMonth(month: string, offset: number): string {
  const [year, number] = month.split("-").map(Number);

  return monthOf(new Date(year, number - 1 + offset, 1));
}

/** "Diciembre de 2026" */
export function monthLabel(month: string): string {
  const [year, number] = month.split("-").map(Number);
  const label = MONTH_NAME.format(new Date(year, number - 1, 1));

  return label.charAt(0).toUpperCase() + label.slice(1);
}

const SHORT_MONTHS = "ene feb mar abr may jun jul ago sep oct nov dic".split(
  " ",
);

/** "2026-12-03" as "3 dic", without going through a time zone */
export function billingDayMonth(date: string): string {
  const [, month, day] = date.split("-").map(Number);

  return `${day} ${SHORT_MONTHS[month - 1]}`;
}

/** "2026-12-03" as "3 dic 2026", without going through a time zone */
export function billingDate(date: string): string {
  return `${billingDayMonth(date)} ${date.slice(0, 4)}`;
}

/** A timestamp as "7 dic 2026, 8:48 am", in the time of the browser */
export function billingDateTime(timestamp: string): string {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const day = `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  const time = `${hours % 12 || 12}:${pad(date.getMinutes())} ${hours < 12 ? "am" : "pm"}`;

  return `${day}, ${time}`;
}
