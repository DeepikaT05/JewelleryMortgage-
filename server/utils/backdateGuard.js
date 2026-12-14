const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Returns today's date string (YYYY-MM-DD) in IST (Asia/Kolkata).
 */
const getTodayISTDateStr = () => {
  const istNow = new Date(Date.now() + IST_OFFSET_MS);
  return istNow.toISOString().split('T')[0];
};

/**
 * Extracts YYYY-MM-DD from a Date or ISO/date string.
 */
const extractDateStr = (input) => {
  if (!input) return getTodayISTDateStr();
  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    const ist = new Date(input.getTime() + IST_OFFSET_MS);
    return ist.toISOString().split('T')[0];
  }
  const str = String(input).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return null;
  const ist = new Date(parsed.getTime() + IST_OFFSET_MS);
  return ist.toISOString().split('T')[0];
};

const toUtcMidnightMs = (yyyyMmDd) => {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

const formatDDMMYYYY = (yyyyMmDd) => {
  const [y, m, d] = yyyyMmDd.split('-');
  return `${d}/${m}/${y}`;
};

/**
 * Checks whether a user with `restrictBackdate7Days` is allowed to create/edit an entry on `dateInput`.
 * Blocks entries that are 7 or more days old (i.e. diffDays >= 7 from today IST).
 */
const checkBackdateRestriction = (user, dateInput, fieldLabel = 'entry date') => {
  if (!user || !user.restrictBackdate7Days) {
    return { allowed: true };
  }

  const entryStr = extractDateStr(dateInput);
  if (!entryStr) {
    return { allowed: false, message: `Invalid ${fieldLabel}` };
  }

  const todayStr = getTodayISTDateStr();
  const todayMs = toUtcMidnightMs(todayStr);
  const entryMs = toUtcMidnightMs(entryStr);
  const diffDays = Math.floor((todayMs - entryMs) / MS_PER_DAY);

  if (diffDays >= 7) {
    const minAllowedDate = new Date(todayMs - 6 * MS_PER_DAY).toISOString().split('T')[0];
    return {
      allowed: false,
      message: `Permission Denied: You cannot make or edit a ${fieldLabel} 7 or more days in the past (oldest allowed date: ${formatDDMMYYYY(minAllowedDate)}).`
    };
  }

  return { allowed: true };
};

module.exports = {
  getTodayISTDateStr,
  checkBackdateRestriction
};
