
'use strict';

const { digitsOnly, monthKeyOf, parseAmount } = require('./util');

function countsTowardLimit(state, transfer) {
  if (!transfer || transfer.own === false) return false;
  if (transfer.status === 'confirmed') return true;
  return state.settings.countUnconfirmed === true;
}

function inMonth(transfer, monthKey) {
  return monthKeyOf(transfer.date) === monthKey;
}

function sum(list, pick = item => item.amount) {
  return list.reduce((total, item) => total + (Number(pick(item)) || 0), 0);
}

function latestRebase(state, line, monthKey) {
  return state.rebases
    .filter(r => r.line === line && r.monthKey === monthKey)
    .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)))[0] || null;
}

function lineUsed(state, line, monthKey) {
  const transfers = state.transfers.filter(
    t => t.line === line && inMonth(t, monthKey)
  );

  const counted = transfers.filter(t => countsTowardLimit(state, t));
  const rebase = latestRebase(state, line, monthKey);

  const base = rebase ? state.settings.monthlyLimit - rebase.remaining : 0;

  const after = rebase
    ? counted.filter(t => String(t.recordedAt) > String(rebase.recordedAt))
    : counted;

  return base + sum(after);
}

function lineRemaining(state, line, monthKey) {
  return Math.max(0, state.settings.monthlyLimit - lineUsed(state, line, monthKey));
}

function usedToday(state, line, todayKey) {
  return sum(state.transfers.filter(
    t => t.line === line && t.date === todayKey && countsTowardLimit(state, t)
  ));
}

function availableLines(state, monthKey) {
  return state.lines
    .map(line => ({
      line,
      used: lineUsed(state, line, monthKey),
      remaining: lineRemaining(state, line, monthKey),
    }))
    .filter(row => row.used < state.settings.stopAtUsed && row.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining || a.line.localeCompare(b.line));
}

function buildLinePlan(state, {
  count,
  monthKey,
  todayKey,
  excludeLines = [],
  excludeUsedToday = false,
}) {
  const excluded = new Set(excludeLines.map(digitsOnly));

  const pool = availableLines(state, monthKey).filter(row => {
    if (excluded.has(row.line)) return false;
    if (excludeUsedToday && usedToday(state, row.line, todayKey) > 0) return false;
    return true;
  });

  return pool.slice(0, count).map(row => ({
    line: row.line,
    amount: Math.min(row.remaining, state.settings.dailyTarget),
    remaining: row.remaining,
  }));
}

function fingerprint(transfer) {
  return [
    transfer.line,
    transfer.amount,
    transfer.date,
    transfer.time || '',
    transfer.ref || '',
  ].join('|');
}

function applyTransfer(state, incoming) {
  const transfer = {
    line: digitsOnly(incoming.line),
    amount: Number(incoming.amount) || 0,
    date: incoming.date,
    time: incoming.time || '',
    ref: incoming.ref || '',
    status: incoming.status === 'confirmed' ? 'confirmed' : 'unconfirmed',
    own: incoming.own !== false,
    source: incoming.source || 'screenshot',
    imageHash: incoming.imageHash || '',
    recordedAt: new Date().toISOString(),
  };

  if (transfer.imageHash && state.transfers.some(
    t => t.imageHash === transfer.imageHash
  )) {
    return { status: 'duplicate-image', transfer };
  }

  const exact = state.transfers.find(t =>
    t.line === transfer.line &&
    t.amount === transfer.amount &&
    t.date === transfer.date &&
    ((transfer.ref && t.ref === transfer.ref) ||
     (transfer.time && t.time === transfer.time))
  );

  if (exact) return { status: 'duplicate', transfer, existing: exact };

  const lookAlike = state.transfers.find(t =>
    t.line === transfer.line &&
    t.amount === transfer.amount &&
    t.date === transfer.date
  );

  state.transfers.push(transfer);

  return {
    status: lookAlike ? 'added-suspect' : 'added',
    transfer,
    lookAlike,
  };
}

function dailyTotals(state, dateKey) {
  const today = state.transfers.filter(t => t.date === dateKey);
  const own = today.filter(t => t.own !== false);
  const other = today.filter(t => t.own === false);

  return {
    all: sum(today),
    allCount: today.length,
    own: sum(own),
    ownCount: own.length,
    other: sum(other),
    otherCount: other.length,
  };
}

function matchLineBySuffix(state, suffix) {
  const digits = digitsOnly(suffix);
  if (!digits) return { error: 'empty' };

  const matches = state.lines.filter(line => line.endsWith(digits));

  if (matches.length === 1) return { line: matches[0] };
  if (matches.length === 0) return { error: 'none' };

  return { error: 'ambiguous', candidates: matches };
}

function applyRebase(state, { line, remaining, monthKey }) {
  state.rebases.push({
    line,
    remaining: Number(remaining),
    monthKey,
    recordedAt: new Date().toISOString(),
  });

  return lineRemaining(state, line, monthKey);
}

function parseSelfReport(text, parseAmountFn = parseAmount) {
  const normalized = String(text || '');

  const match = /(\d{4,5})\s*(?:فاضل|فاضله|فاضلة|باقي|باقى|متبقي|متبقى)/.exec(
    normalized.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  );

  if (!match) return null;

  const amount = parseAmountFn(normalized.slice(match.index + match[0].length));

  if (!amount) return null;

  return { suffix: match[1], remaining: amount };
}

function addLines(state, numbers) {
  const added = [];

  for (const raw of numbers) {
    const line = digitsOnly(raw);

    if (line.length < 10) continue;

    if (!state.lines.includes(line)) {
      state.lines.push(line);
      added.push(line);
    }
  }

  return added;
}

function removeLines(state, numbers) {
  const wanted = new Set(numbers.map(digitsOnly));
  const before = state.lines.length;

  state.lines = state.lines.filter(line => !wanted.has(line));

  return before - state.lines.length;
}

function markOwn(state, transfer) {
  return {
    ...transfer,
    own: state.lines.includes(digitsOnly(transfer.line)),
  };
}

module.exports = {
  countsTowardLimit,
  inMonth,
  lineUsed,
  lineRemaining,
  usedToday,
  availableLines,
  buildLinePlan,
  applyTransfer,
  dailyTotals,
  matchLineBySuffix,
  applyRebase,
  parseSelfReport,
  addLines,
  removeLines,
  markOwn,
  fingerprint,
};
