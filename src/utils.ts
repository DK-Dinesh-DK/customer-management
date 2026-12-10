export function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateInvoiceNumber(existingInvoices: { id: string }[]) {
  const existing = new Set(existingInvoices.map((invoice) => invoice.id));
  let number = "";

  do {
    const digitCount = 6 + Math.floor(Math.random() * 3);
    const minimum = 10 ** (digitCount - 1);
    const maximum = 10 ** digitCount - 1;
    number = String(
      minimum + Math.floor(Math.random() * (maximum - minimum + 1)),
    );
  } while (existing.has(number));

  return number;
}

export function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}
