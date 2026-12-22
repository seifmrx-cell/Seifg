
'use strict';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toAsciiDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)));
}

function digitsOnly(value) {
  return toAsciiDigits(value).replace(/\D+/g, '');
}

function parseAmount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }

  const text = toAsciiDigits(value).replace(/[,\u066C]/g, '').trim();
  if (!text) return null;

  const thousands = /(\d+(?:\.\d+)?)\s*(?:k|alf|الف|ألف|الاف|آلاف)/i.exec(text);

  if (thousands) {
    return Math.round(Number(thousands[1]) * 1000);
  }

  const plain = /(\d+(?:\.\d+)?)/.exec(text);
  return plain ? Math.round(Number(plain[1])) : null;
}

function localDateKey(date = new Date(), timeZone = 'Africa/Cairo') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const get = type => parts.find(p => p.type === type)?.value || '';

  return `${get('year')}-${get('month')}-${get('day')}`;
}

function monthKeyOf(dateKey) {
  return String(dateKey || '').slice(0, 7);
}

function currentMonthKey(now = new Date(), timeZone = 'Africa/Cairo') {
  return monthKeyOf(localDateKey(now, timeZone));
}

function normalizeDateKey(raw, fallback) {
  const digits = digitsOnly(raw);

  if (digits.length === 8) {
    if (Number(digits.slice(0, 4)) > 1990) {
      return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
    }

    return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
  }

  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(toAsciiDigits(raw));

  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  return fallback;
}

function roundTo(value, step) {
  if (!step) return value;
  return Math.round(value / step) * step;
}

module.exports = {
  toAsciiDigits,
  digitsOnly,
  parseAmount,
  localDateKey,
  monthKeyOf,
  currentMonthKey,
  normalizeDateKey,
  roundTo,
};
