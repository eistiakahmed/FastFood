const bdt = new Intl.NumberFormat('en-BD', {
  style: 'currency',
  currency: 'BDT',
  maximumFractionDigits: 2,
});

/** API money values are Prisma Decimals serialised as strings (or numbers). */
export function formatMoney(value: number | string): string {
  const amount = typeof value === 'string' ? Number(value) : value;
  return Number.isFinite(amount) ? bdt.format(amount) : '—';
}
