let pdhLine = null;
let pdlLine = null;

function getUtcDayKey(unixSec) {
  const d = new Date(unixSec * 1000);
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}

export function calculatePreviousDayOHLC(candles) {
  if (!candles || candles.length === 0) return null;

  const latestDayKey = getUtcDayKey(candles[candles.length - 1].time);
  let prevDayKey = null;
  let high = -Infinity;
  let low = Infinity;
  let close = null;

  for (let i = candles.length - 1; i >= 0; i--) {
    const c = candles[i];
    const dayKey = getUtcDayKey(c.time);

    if (dayKey === latestDayKey) continue; // skip today's forming candles

    if (prevDayKey === null) {
      prevDayKey = dayKey;
      close = c.close; // last candle of yesterday
    }

    if (dayKey !== prevDayKey) break;

    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
  }

  if (prevDayKey === null) return null;
  return { high, low, close };
}

export function updatePDHPDLLines(series, candles, visible = true) {
  clearPDHPDLLines(series);
  if (!visible) return;

  const prev = calculatePreviousDayOHLC(candles);
  if (!prev) return;

  pdhLine = series.createPriceLine({
    price: prev.high,
    color: '#ef5350',
    lineWidth: 1,
    lineStyle: 2,
    axisLabelVisible: true,
    title: 'PDH',
  });

  pdlLine = series.createPriceLine({
    price: prev.low,
    color: '#26a69a',
    lineWidth: 1,
    lineStyle: 2,
    axisLabelVisible: true,
    title: 'PDL',
  });
}

export function clearPDHPDLLines(series) {
  if (pdhLine) {
    series.removePriceLine(pdhLine);
    pdhLine = null;
  }
  if (pdlLine) {
    series.removePriceLine(pdlLine);
    pdlLine = null;
  }
}
