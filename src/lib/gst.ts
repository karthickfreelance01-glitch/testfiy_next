/**
 * Fees are GST-inclusive (18% = 9% CGST + 9% SGST), as shown on the prototype's
 * payment summary and invoice: ₹1,499 = ₹1,270.34 + ₹114.33 + ₹114.33.
 */
export const GST_RATE = 0.18;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function splitGst(total: number) {
  const taxable = round2(total / (1 + GST_RATE));
  const tax = round2(total - taxable);
  const cgst = round2(tax / 2);
  return { total: round2(total), taxable, gst: tax, cgst, sgst: round2(tax - cgst) };
}
