export function getCampusTodayString(timeZone = 'Asia/Kolkata', now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
}

export function pad2(num) {
  return String(num).padStart(2, '0');
}

export function formatYearMonthDay(year, monthIndex0, day) {
  return `${year}-${pad2(monthIndex0 + 1)}-${pad2(day)}`;
}

export function parseYearMonth(dateStr) {
  const [y, m] = String(dateStr).split('-').map(Number);
  return { year: y, monthIndex0: m - 1 };
}

export function addMonthsToYearMonth(year, monthIndex0, delta) {
  const date = new Date(Date.UTC(year, monthIndex0 + delta, 1));
  return {
    year: date.getUTCFullYear(),
    monthIndex0: date.getUTCMonth(),
  };
}

export function getMonthBounds(year, monthIndex0) {
  const fromDate = formatYearMonthDay(year, monthIndex0, 1);
  const nextMonth = addMonthsToYearMonth(year, monthIndex0, 1);
  const toDate = formatYearMonthDay(nextMonth.year, nextMonth.monthIndex0, 1);
  return { fromDate, toDate };
}

export function getMonthLabel(year, monthIndex0) {
  const date = new Date(Date.UTC(year, monthIndex0, 1));
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function getMonthGridDays(year, monthIndex0) {
  const firstDayOfWeek = new Date(Date.UTC(year, monthIndex0, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const cells = [];

  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      day,
      dateStr: formatYearMonthDay(year, monthIndex0, day),
    });
  }

  return cells;
}

export function diffCalendarDays(startDateStr, endDateStr) {
  if (!startDateStr || !endDateStr) return 0;
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((endUtc - startUtc) / (24 * 60 * 60 * 1000));
}

export function isDateStartBlocked(dateStr, blockedRanges = []) {
  return blockedRanges.some(
    (range) => range.startDate <= dateStr && dateStr < range.endDate
  );
}

export function doesRangeOverlapBlocked(startDateStr, endDateStr, blockedRanges = []) {
  return blockedRanges.some(
    (range) => range.startDate < endDateStr && range.endDate > startDateStr
  );
}

export function formatReadableDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}
