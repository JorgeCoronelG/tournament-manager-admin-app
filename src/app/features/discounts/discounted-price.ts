import { discountDuration } from "./discount-duration";
import { DiscountTerms } from "./discount.model";

/** What a monthly price becomes while a discount lasts */
export function discountedPrice(price: number, discount: DiscountTerms) {
  return {
    // Rounded to cents
    price: Math.round(price * (100 - discount.percentage)) / 100,
    /** Nothing is ever paid: it is shown apart */
    free:
      discount.percentage === 100 &&
      discount.duration_type === "whole_tournament",
    durationKey: discountDuration(discount, "durationColumn"),
  };
}
