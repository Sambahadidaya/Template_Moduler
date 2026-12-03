/**
 * Utilitas Aritmetika Uang Presisi Tinggi (Kompatibel PostgreSQL NUMERIC(18,2)).
 * Seluruh operasi hitung di JavaScript dikonversi ke satuan terkecil (BigInt sen = x100)
 * agar 100% bebas dari galat IEEE-754 floating-point, lalu dikembalikan ke format NUMERIC(18,2).
 */

export function toScaledCentsBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (value === null || value === undefined || value === '') return 0n;

  const cleaned = String(value).trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return 0n;
  }

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const cents = BigInt(wholePart) * 100n + BigInt(paddedFrac);
  return isNegative ? -cents : cents;
}

export function fromScaledCentsToNumericString(centsBigInt) {
  const big = BigInt(centsBigInt);
  const isNegative = big < 0n;
  const abs = isNegative ? -big : big;
  const whole = abs / 100n;
  const frac = String(abs % 100n).padStart(2, '0');
  return `${isNegative ? '-' : ''}${whole.toString()}.${frac}`;
}

export function fromScaledCentsToNumber(centsBigInt) {
  return Number(fromScaledCentsToNumericString(centsBigInt));
}

export function addAmounts(...amounts) {
  const total = amounts.reduce((acc, item) => acc + toScaledCentsBigInt(item), 0n);
  return fromScaledCentsToNumericString(total);
}

export function subtractAmounts(left, right) {
  const diff = toScaledCentsBigInt(left) - toScaledCentsBigInt(right);
  return fromScaledCentsToNumericString(diff);
}

export function multiplyUnitByQty(unitAmount, qtySmallInt = 1) {
  const safeQty = BigInt(Math.max(1, Math.min(32767, Math.trunc(Number(qtySmallInt) || 1))));
  const totalCents = toScaledCentsBigInt(unitAmount) * safeQty;
  return fromScaledCentsToNumericString(totalCents);
}

/**
 * Menghitung harga bruto, potongan diskon (persentase / nominal tetap),
 * dan nominal bersih menggunakan aritmetika integer BigInt sen (anti floating-point).
 */
export function computeFormPricing({
  unitAmount = '0.00',
  qty = 1,
  discountType = 'none',
  discountValue = '0.00',
}) {
  const safeQty = BigInt(Math.max(1, Math.min(32767, Math.trunc(Number(qty) || 1))));
  const unitCents = toScaledCentsBigInt(unitAmount);
  const grossCents = unitCents < 0n ? 0n : unitCents * safeQty;

  let discountCents = 0n;
  const valCents = toScaledCentsBigInt(discountValue);

  if (discountType === 'percentage' && valCents > 0n && grossCents > 0n) {
    // valCents = persen * 100 (misal 10% -> 1000n). Pembulatan half-up ke sen terdekat:
    const clampedPctCents = valCents > 10000n ? 10000n : valCents;
    discountCents = (grossCents * clampedPctCents + 5000n) / 10000n;
  } else if (discountType === 'fixed' && valCents > 0n && grossCents > 0n) {
    // Potongan nominal tetap berlaku per transaksi atau dikalikan? Standar: potongan dari total atau per transaksi,
    // dibatasi maksimal sebesar grossCents agar tidak negatif.
    discountCents = valCents > grossCents ? grossCents : valCents;
  }

  if (discountCents > grossCents) {
    discountCents = grossCents;
  }

  const netCents = grossCents - discountCents;

  return {
    grossAmount: fromScaledCentsToNumericString(grossCents),
    discountAmount: fromScaledCentsToNumericString(discountCents),
    netAmount: fromScaledCentsToNumericString(netCents),
    hasDiscount: discountCents > 0n,
  };
}

export function isBalancedAmounts(totalDebit, totalCredit) {
  const d = toScaledCentsBigInt(totalDebit);
  const c = toScaledCentsBigInt(totalCredit);
  return d > 0n && d === c;
}

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatCurrencyIDR(value) {
  const numericVal = fromScaledCentsToNumber(toScaledCentsBigInt(value));
  return idrFormatter.format(numericVal);
}
