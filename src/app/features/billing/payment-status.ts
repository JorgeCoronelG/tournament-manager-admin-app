import { PaymentStatus } from "./billing.model";

/** Colors of the chip of each payment status in the table */
export const PAYMENT_STATUS_CLASSES: Record<PaymentStatus, string> = {
  pending: "bg-amber-500/10 text-amber-800 dark:text-amber-400",
  paid: "bg-green-600/10 text-green-800 dark:text-green-400",
  no_charge: "bg-gray-500/10 text-gray-600 dark:text-gray-400",
};

export const PAYMENT_STATUSES = Object.keys(
  PAYMENT_STATUS_CLASSES,
) as PaymentStatus[];

export const OVERDUE_CLASSES = "bg-red-600/10 text-red-800 dark:text-red-400";

/** The options of the status filter */
export const STATUS_FILTERS = [...PAYMENT_STATUSES, "overdue"] as const;
