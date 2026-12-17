export class PhysicsInputError extends Error {
  constructor(field, message) {
    super(message);
    this.name = 'PhysicsInputError';
    this.field = field;
  }
}

export function parseLocalizedNumber(value, field) {
  const text = String(value).trim();
  if (!/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) {
    throw new PhysicsInputError(field, `${field}: masukkan angka dengan koma atau titik desimal.`);
  }
  const number = Number(text.replace(',', '.'));
  if (!Number.isFinite(number)) {
    throw new PhysicsInputError(field, `${field}: nilai harus berupa angka yang valid.`);
  }
  return number;
}

export function validateRange(value, min, max, field, { minExclusive = false } = {}) {
  if (!Number.isFinite(value)) {
    throw new PhysicsInputError(field, `${field}: nilai harus berupa angka yang valid.`);
  }
  const belowMinimum = minExclusive ? value <= min : value < min;
  if (belowMinimum || value > max) {
    const minText = minExclusive ? `lebih besar dari ${min}` : `minimal ${min}`;
    throw new PhysicsInputError(field, `${field}: masukkan nilai ${minText} dan maksimal ${max}.`);
  }
  return value;
}

export function sampleTimes(endTime, count = 21, extraTimes = []) {
  const values = Array.from({ length: count }, (_, index) => endTime * index / (count - 1));
  return [...new Set([...values, ...extraTimes].filter((time) => (
    Number.isFinite(time) && time >= 0 && time <= endTime
  )).map((time) => Number(time.toFixed(8))))].sort((a, b) => a - b);
}
