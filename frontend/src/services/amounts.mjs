// All values sent to contracts use exact integer units (18 decimals).
export const SCALE = 10n ** 18n;
export const SLIPPAGE_BPS = 50n;
export function normalizeAmount(value) {
  return String(value).trim().replace(',', '.');
}
export function parseAmount(value) {
  const text = normalizeAmount(value);
  if (!/^(?:[0-9]+(?:\.[0-9]{0,18})?|\.[0-9]{1,18})$/.test(text)) {
    throw new Error('Введіть невід’ємну суму, не більше 18 знаків після коми.');
  }
  const [whole = '0', fraction = ''] = text.split('.');
  const result = BigInt(whole || '0') * SCALE + BigInt(fraction.padEnd(18, '0'));
  if (result > (1n << 112n) - 1n) throw new Error('Сума перевищує допустимий розмір пулу.');
  return result;
}
export function formatAmount(units) {
  const whole = units / SCALE;
  const fraction = (units % SCALE).toString().padStart(18, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
export function safeUnits(value) {
  try { return parseAmount(value); } catch { return 0n; }
}
export function minimumAmount(value) {
  return formatAmount(parseAmount(value) * (10000n - SLIPPAGE_BPS) / 10000n);
}
export function portion(value, percent) {
  return formatAmount(parseAmount(value) * BigInt(percent) / 100n);
}
export function proportionalAmount(value, reserveIn, reserveOut) {
  const amount = parseAmount(value), input = parseAmount(reserveIn), output = parseAmount(reserveOut);
  if (input === 0n) return '';
  // Round up by at most one unit so the entered asset stays the limiting budget.
  return formatAmount((amount * output + input - 1n) / input);
}
export function redemption(value, reserve, totalSupply) {
  const supply = safeUnits(totalSupply);
  return supply > 0n ? formatAmount(safeUnits(value) * safeUnits(reserve) / supply) : '0';
}
export function amountError(value, balance) {
  try {
    const units = parseAmount(value);
    if (units === 0n) return 'Введіть суму більшу за нуль.';
    if (balance !== undefined && units > parseAmount(balance)) return 'Недостатній баланс токенів.';
    return '';
  } catch (error) { return error.message; }
}

// Display ratios without ever dividing by a rounded display value.
export function ratioLabel(numerator, denominator, digits = 6) {
  const top = safeUnits(numerator), bottom = safeUnits(denominator);
  if (bottom === 0n) return '—';
  const scale = 10n ** BigInt(digits), value = top * scale / bottom;
  if (top > 0n && value === 0n) return '<0,' + '0'.repeat(digits - 1) + '1';
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(digits, '0').replace(/0+$/, '');
  return whole.toLocaleString('uk-UA') + (fraction ? ',' + fraction : '');
}
