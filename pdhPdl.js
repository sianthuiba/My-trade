let pdhLine = null;
let pdlLine = null;

function getUtcDayKey(unixSec) {
  const d = new Date(unixSec * 1000);
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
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
