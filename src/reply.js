
'use strict';

const fmt = new Intl.NumberFormat('en-US');

function money(value) {
  return fmt.format(Math.round(Number(value) || 0));
}

function lineMessages(plan) {
  return plan.map(row => `${row.line}\n${money(row.amount)}`);
}

function batchSummary({
  added,
  duplicates,
  suspects,
  others,
  total,
  count
}) {
  const lines = [];

  lines.push(`اتحسب ${count} تحويل = ${money(total)}`);

  if (duplicates > 0) {
    lines.push(`شيلت ${duplicates} صورة مكررة.`);
  }

  if (others > 0) {
    lines.push(
      `فيه ${others} تحويل على أرقام مش من خطوطك، محسبتهاش في الليستة.`
    );
  }

  if (suspects.length > 0) {
    lines.push(
      'خد بالك: دول نفس الرقم ونفس المبلغ في نفس اليوم، قولي اتحويلين ولا صورة مكررة:'
    );

    for (const row of suspects) {
      lines.push(`${row.line} — ${money(row.amount)}`);
    }
  }

  return lines.join('\n');
}

function batchLines(added) {
  if (added.length === 0) {
    return 'مفيش تحويلات جديدة.';
  }

  return added
    .map(t =>
      `${t.line} — ${money(t.amount)}${
        t.status === 'confirmed' ? '' : ' (مش مؤكد)'
      }`
    )
    .join('\n');
}

function dailyTotal(totals) {
  return [
    `كل النهارده: ${money(totals.all)} في ${totals.allCount} تحويل`,
    `منهم على خطوطك: ${money(totals.own)} في ${totals.ownCount} تحويل`,
    totals.otherCount > 0
      ? `على أرقام تانية: ${money(totals.other)} في ${totals.otherCount} تحويل`
      : ''
  ]
    .filter(Boolean)
    .join('\n');
}

function statusText(rows, monthKey, stopAtUsed = 80000) {
  if (rows.length === 0) {
    return 'مفيش خطوط متسجلة. ابعتلي صورة فيها أرقام الخطوط.';
  }

  const open = rows.filter(
    row => row.used < stopAtUsed && row.remaining > 0
  );

  const head =
    `شهر ${monthKey}: ${open.length} خط متاح من ${rows.length}.`;

  const body = rows
    .slice()
    .sort((a, b) => b.remaining - a.remaining)
    .map(
      row => `${row.line} فاضله ${money(row.remaining)}`
    )
    .join('\n');

  return `${head}\n${body}`;
}

function selfReportApplied(line, remaining) {
  return `${line} فاضله ${money(remaining)}. تمام، مشيت على رقمك.`;
}

const helpText = [
  'أنا بحسب تحويلات الخطوط.',
  'ابعتلي صور التحويلات، وقولي «ابدأ» لما تحب أحسبهم.',
  '«عايز ١٠ خطوط» — أبعتهالك كل خط في رسالة لوحده.',
  '«كله النهارده كام» — إجمالي اليوم.',
  '«٦٧١٨ فاضله ٤٠ الف» — أسجل الفاضي على الخط زي ما قلت.',
  '«فاضل كام» — حالة كل خط.'
].join('\n');

module.exports = {
  money,
  lineMessages,
  batchSummary,
  batchLines,
  dailyTotal,
  statusText,
  selfReportApplied,
  helpText
};

