function toNumber(value) {
  if (value === null || value === undefined || value === '') return NaN;
  return typeof value === 'number' ? value : parseFloat(value);
}

export function assertNonNegativeAmount(value, fieldName = 'amount') {
  const n = toNumber(value);
  if (!Number.isFinite(n)) {
    throw new Error(`${fieldName} must be a valid number`);
  }
  if (n < 0) {
    throw new Error(`${fieldName} cannot be negative`);
  }
}

export function assertNotFutureDate(isoDate, fieldName = 'date') {
  if (!isoDate) return;
  const dateOnly = new Date(isoDate).toISOString().split('T')[0];
  const today = new Date().toISOString().split('T')[0];
  if (dateOnly > today) {
    throw new Error(`${fieldName} cannot be in the future`);
  }
}

export async function assertInvoiceNumberUnique({ invoicesDB, clientId, invoiceNumber, excludeId = null }) {
  if (!clientId) throw new Error('client is required');
  if (!invoiceNumber) throw new Error('invoice number is required');

  const list = await invoicesDB.getByClient(clientId);
  const dup = (list || []).find((inv) => inv.invoiceNumber === invoiceNumber && inv.id !== excludeId);
  if (dup) {
    throw new Error(`Invoice number "${invoiceNumber}" already exists for this client`);
  }
}

