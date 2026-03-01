function toNumber(value) {
  if (value === null || value === undefined || value === '') return NaN;
  return typeof value === 'number' ? value : parseFloat(value);
}

// -----------------------------------------------------------------------------
// Phone validation (E.164)
// -----------------------------------------------------------------------------
// We can't truly verify the number exists without SMS/OTP, but we can enforce a
// strict, real-world format to prevent random text:
// - Must start with +
// - Country code can't start with 0
// - Total digits after +: 8..15
//
// Example: +201012345678
export function normalizePhoneE164(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // Always return +<digits> so users can type without '+'
  return `+${digits}`;
}

export function isValidPhoneE164(input) {
  const normalized = normalizePhoneE164(input);
  // E.164: + followed by 8..15 digits, first digit 1..9
  return /^\+[1-9]\d{7,14}$/.test(normalized);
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

