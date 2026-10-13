import { fetchTable } from './tushare-client.js';

type CalendarCache = {
  tradingDays: Set<string>;
  nonTradingDays: Set<string>;
  loadedStart: string;
  loadedEnd: string;
};

let cache: CalendarCache | null = null;
let lastFetchDurationMs = 0;

const MARKET_OPEN = '09:30';
const MARKET_CLOSE = '15:00';

async function ensureCalendar(date: string): Promise<CalendarCache> {
  if (cache && date >= cache.loadedStart && date <= cache.loadedEnd) {
    return cache;
  }

  const calYear = date.slice(0, 4);
  const start = `${calYear}-01-01`;
  const end = `${calYear}-12-31`;

  const t0 = Date.now();
  const table = await fetchTable('trade_cal', {
    exchange: 'SSE',
    start_date: start.replace(/-/g, ''),
    end_date: end.replace(/-/g, ''),
  }, ['cal_date', 'is_open']);
  lastFetchDurationMs = Date.now() - t0;

  const tradingDays = new Set<string>();
  const nonTradingDays = new Set<string>();

  for (const row of table.rows) {
    const calDate = String(row[0]);
    const isOpen = row[1] === 1 || row[1] === '1';
    const formatted = `${calDate.slice(0, 4)}-${calDate.slice(4, 6)}-${calDate.slice(6, 8)}`;
    if (isOpen) {
      tradingDays.add(formatted);
    } else {
      nonTradingDays.add(formatted);
    }
  }

  cache = { tradingDays, nonTradingDays, loadedStart: start, loadedEnd: end };
  return cache;
}

export async function isTradingDay(date: string): Promise<boolean> {
  const cal = await ensureCalendar(date);
  return cal.tradingDays.has(date);
}

export async function nextTradingDay(after: string): Promise<string> {
  const cal = await ensureCalendar(after);

  const [y, m, d] = after.split('-').map(Number);
  let current = new Date(y, m - 1, d);

  for (let i = 0; i < 30; i++) {
    current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
    const ds = `${String(current.getFullYear()).padStart(4, '0')}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
    if (cal.tradingDays.has(ds)) return ds;
  }

  throw new Error(`No trading day found within 30 days after ${after}`);
}

export async function marketTimes(date: string): Promise<{ open: string; close: string } | null> {
  const isOpen = await isTradingDay(date);
  if (!isOpen) return null;
  return { open: MARKET_OPEN, close: MARKET_CLOSE };
}

export function getCacheStats() {
  return {
    hasCache: cache !== null,
    tradingDays: cache?.tradingDays.size ?? 0,
    loadedRange: cache ? `${cache.loadedStart} to ${cache.loadedEnd}` : null,
    lastFetchMs: lastFetchDurationMs,
  };
}

export function clearCalendarCache(): void {
  cache = null;
  lastFetchDurationMs = 0;
}