const chartEl = document.getElementById('chart');
const canvas = document.getElementById('draw-canvas');
const ctx = canvas.getContext('2d');

const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const replayBtn = document.getElementById('replay-btn');
const liveBtn = document.getElementById('live-btn');
const buyBtn = document.getElementById('buy-btn');
const sellBtn = document.getElementById('sell-btn');
const tfButtons = document.querySelectorAll('.tf-btn');
const m15PivotsBtn = document.getElementById('m15-pivots-btn');
const h4PivotsBtn = document.getElementById('h4-pivots-btn');
const dailyPivotsBtn = document.getElementById('daily-pivots-btn');
const weeklyPivotsBtn = document.getElementById('weekly-pivots-btn');
const drawButtons = document.querySelectorAll('.draw-btn[data-tool]');
const deleteSelectedBtn = document.getElementById('delete-selected');
const clearBtn = document.getElementById('clear-drawings');
const exportDrawingsBtn = document.getElementById('export-drawings-btn');
const importDrawingsBtn = document.getElementById('import-drawings-btn');
const importDrawingsFile = document.getElementById('import-drawings-file');
const exportPngBtn = document.getElementById('export-png-btn');

// Pip / Lot Calculator UI
const calcToggleBtn = document.getElementById('calc-toggle-btn');
const calcCloseBtn = document.getElementById('calc-close-btn');
const calcPanel = document.getElementById('pip-calc-panel');
const calcPair = document.getElementById('calc-pair');
const calcBalance = document.getElementById('calc-balance');
const calcRiskPct = document.getElementById('calc-risk-pct');
const calcEntry = document.getElementById('calc-entry');
const calcSl = document.getElementById('calc-sl');
const calcTp = document.getElementById('calc-tp');
const calcUseCloseBtn = document.getElementById('calc-use-close-btn');
const calcUseHlineBtn = document.getElementById('calc-use-hline-btn');
const calcLinesBtn = document.getElementById('calc-lines-btn');

const outRiskUsd = document.getElementById('out-risk-usd');
const outRewardUsd = document.getElementById('out-reward-usd');
const outRr = document.getElementById('out-rr');
const outPips = document.getElementById('out-pips');
const outTpPips = document.getElementById('out-tp-pips');
const outLots = document.getElementById('out-lots');

// Journal UI
const journalToggleBtn = document.getElementById('journal-toggle-btn');
const journalDrawer = document.getElementById('journal-drawer');
const journalTbody = document.getElementById('journal-tbody');
const journalCount = document.getElementById('journal-count');
const journalStats = document.getElementById('journal-stats');
const addManualTradeBtn = document.getElementById('add-manual-trade-btn');
const exportCsvBtn = document.getElementById('export-csv-btn');
const clearJournalBtn = document.getElementById('clear-journal-btn');

// Replay UI
const replayControls = document.getElementById('replay-controls');
const replayStartDt = document.getElementById('replay-start-dt');
const replayGoBtn = document.getElementById('replay-go-btn');
const playPauseBtn = document.getElementById('play-pause-btn');
const stepBtn = document.getElementById('step-btn');
const speedBtn = document.getElementById('speed-btn');
const resetReplayBtn = document.getElementById('reset-replay-btn');

const chart = LightweightCharts.createChart(chartEl, {
  layout: {
    background: { color: '#0f1419' },
    textColor: '#9aa4b2',
  },
  grid: {
    vertLines: { color: '#1a222d' },
    horzLines: { color: '#1a222d' },
  },
  crosshair: {
    mode: LightweightCharts.CrosshairMode.Normal,
  },
  rightPriceScale: {
    borderColor: '#242e3b',
    autoScale: true,
  },
  timeScale: {
    borderColor: '#242e3b',
    timeVisible: true,
    secondsVisible: false,
    rightOffset: 100,
    fixLeftEdge: false,
    fixRightEdge: false,
  },
  handleScroll: {
    mouseWheel: true,
    pressedMouseMove: true,
    horzTouchDrag: true,
    vertTouchDrag: true,
  },
  handleScale: {
    axisPressedMouseMove: true,
    mouseWheel: true,
    pinch: true,
  },
});

const candleSeries = chart.addCandlestickSeries({
  upColor: '#089981',
  downColor: '#f23645',
  borderVisible: false,
  wickUpColor: '#089981',
  wickDownColor: '#f23645',
});

// Storage Keys
const DRAWINGS_KEY = 'paxg_drawings_v1';
const SETTINGS_KEY = 'paxg_chart_settings_v1';
const JOURNAL_KEY = 'paxg_trade_journal_v1';

// App State
const TF_SECONDS = { '15m': 900, '1H': 3600, '4H': 14400 };
const TF_BINANCE = { '15m': '15m', '1H': '1h', '4H': '4h' };

let mode = 'live';
let currentTf = '15m';
let ws = null;
let simTimer = null;
let currentBar = null;
let markers = [];
let loadedCandles = [];

// Pivot State
let show15mPivots = false;
let show4hPivots = false;
let showDailyPivots = false;
let showWeeklyPivots = false;
let pivotLines = [];
let pivotRenderSeq = 0;

// Replay State
let replayHistory = [];
let replayIndex = 0;
let replayTimer = null;
let replayPlaying = false;
const replaySpeeds = [1000, 400, 150];
const replaySpeedLabels = ['1x', '2x', '5x'];
let replaySpeedIdx = 0;
let isEditingReplayDate = false;

// Draggable Trade Setup
let showTradeLines = true;
let tradeSetup = { entry: null, sl: null, tp: null };

// Drawing State
let activeTool = 'cursor';
let drawings = [];
let selectedIndex = -1;
let draftStart = null;
let draftPoints = [];
let hoverPoint = null;
let dragState = null;
let isPanningChart = false;
let rafPending = false;

// Journal State
let journalEntries = loadJournal();
let activeJournalId = journalEntries[0]?.id || null;
let reopenedRowId = null;

function saveDrawings() {
  try { localStorage.setItem(DRAWINGS_KEY, JSON.stringify(drawings)); } catch {}
}

function loadDrawings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DRAWINGS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function saveChartSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        showTradeLines,
        tradeSetup,
        show15mPivots,
        show4hPivots,
        showDailyPivots,
        showWeeklyPivots,
      })
    );
  } catch {}
}

function loadChartSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!s) return;
    if (typeof s.showTradeLines === 'boolean') showTradeLines = s.showTradeLines;
    if (s.tradeSetup && typeof s.tradeSetup === 'object') {
      tradeSetup = {
        entry: s.tradeSetup.entry ?? null,
        sl: s.tradeSetup.sl ?? null,
        tp: s.tradeSetup.tp ?? null,
      };
    }
    if (typeof s.show15mPivots === 'boolean') show15mPivots = s.show15mPivots;
    if (typeof s.show4hPivots === 'boolean') show4hPivots = s.show4hPivots;
    if (typeof s.showDailyPivots === 'boolean') showDailyPivots = s.showDailyPivots;
    if (typeof s.showWeeklyPivots === 'boolean') showWeeklyPivots = s.showWeeklyPivots;
  } catch {}
}

function scheduleRenderDrawings() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    renderDrawings();
  });
}

function activateCursorTool() {
  activeTool = 'cursor';
  drawButtons.forEach((b) => b.classList.toggle('active', b.dataset.tool === 'cursor'));
  draftStart = null;
  draftPoints = [];
  hoverPoint = null;
  canvas.style.pointerEvents = 'none';
  canvas.style.cursor = 'default';
}

function resizeAll() {
  const w = Math.max(0, chartEl.clientWidth);
  const h = Math.max(0, chartEl.clientHeight);
  chart.applyOptions({ width: w, height: h });
  canvas.width = w;
  canvas.height = h;
  scheduleRenderDrawings();
}

const chartResizeObserver = new ResizeObserver(resizeAll);
chartResizeObserver.observe(chartEl);
window.addEventListener('resize', resizeAll);

// Coordinate mapping
function screenToPoint(x, y) {
  const ts = chart.timeScale();
  const range = ts.getVisibleLogicalRange();
  const w = chartEl.clientWidth;
  let logical = ts.coordinateToLogical(x);
  if (logical == null && range && w > 0) {
    logical = range.from + (x / w) * (range.to - range.from);
  }
  const price = candleSeries.coordinateToPrice(y);
  if (logical == null || price == null) return null;
  return { logical, price };
}

function pointToScreen(p) {
  const ts = chart.timeScale();
  const range = ts.getVisibleLogicalRange();
  const w = chartEl.clientWidth;
  let x = ts.logicalToCoordinate(p.logical);
  if (x == null && range && w > 0) {
    x = ((p.logical - range.from) / (range.to - range.from)) * w;
  }
  const y = candleSeries.priceToCoordinate(p.price);
  if (x == null || y == null) return null;
  return { x, y };
}

function getStructureLabels(points) {
  const labels = [];
  let lastHigh = null;
  let lastLow = null;
  for (let i = 0; i < points.length; i++) {
    const p = points[i].price;
    if (i === 0) { labels.push(''); continue; }
    const prev = points[i - 1].price;
    if (p > prev) {
      labels.push(lastHigh === null ? 'H' : p >= lastHigh ? 'HH' : 'LH');
      lastHigh = p;
    } else {
      labels.push(lastLow === null ? 'L' : p <= lastLow ? 'LL' : 'HL');
      lastLow = p;
    }
  }
  return labels;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function cloneDrawing(d) {
  return JSON.parse(JSON.stringify(d));
}

function findTradeLineHit(mx, my) {
  if (!showTradeLines) return null;
  const HIT = 8;
  const targets = [
    { key: 'tp', price: tradeSetup.tp },
    { key: 'entry', price: tradeSetup.entry },
    { key: 'sl', price: tradeSetup.sl },
  ];
  for (const t of targets) {
    if (t.price == null || !Number.isFinite(t.price)) continue;
    const y = candleSeries.priceToCoordinate(t.price);
    if (y != null && Math.abs(my - y) <= HIT && mx >= 0 && mx <= canvas.width - 68) {
      return { index: -1, mode: 'trade-line', handleKey: t.key };
    }
  }
  return null;
}

function findHit(mx, my) {
  const HIT = 9;
  const lineHit = findTradeLineHit(mx, my);
  if (lineHit) return lineHit;

  if (selectedIndex >= 0 && drawings[selectedIndex]) {
    const d = drawings[selectedIndex];
    if (d.type === 'trend' || d.type === 'fvg') {
      const s1 = pointToScreen(d.p1);
      const s2 = pointToScreen(d.p2);
      if (s1 && Math.hypot(mx - s1.x, my - s1.y) <= HIT + 3) {
        return { index: selectedIndex, mode: 'handle', handleKey: 'p1' };
      }
      if (s2 && Math.hypot(mx - s2.x, my - s2.y) <= HIT + 3) {
        return { index: selectedIndex, mode: 'handle', handleKey: 'p2' };
      }
    } else if (d.type === 'structure') {
      for (let j = 0; j < d.points.length; j++) {
        const s = pointToScreen(d.points[j]);
        if (s && Math.hypot(mx - s.x, my - s.y) <= HIT + 3) {
          return { index: selectedIndex, mode: 'handle', handleKey: j };
        }
      }
    }
  }

  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (d.type === 'hline') {
      const y = candleSeries.priceToCoordinate(d.price);
      if (y != null && Math.abs(my - y) <= HIT) return { index: i, mode: 'move' };
    } else if (d.type === 'trend') {
      const s1 = pointToScreen(d.p1);
      const s2 = pointToScreen(d.p2);
      if (s1 && s2 && distToSegment(mx, my, s1.x, s1.y, s2.x, s2.y) <= HIT) {
        return { index: i, mode: 'move' };
      }
    } else if (d.type === 'fvg') {
      const s1 = pointToScreen(d.p1);
      const s2 = pointToScreen(d.p2);
      if (!s1 || !s2) continue;
      const x1 = Math.min(s1.x, s2.x);
      const x2 = Math.max(s1.x, s2.x);
      const y1 = Math.min(s1.y, s2.y);
      const y2 = Math.max(s1.y, s2.y);
      if (mx >= x1 - HIT && mx <= x2 + HIT && my >= y1 - HIT && my <= y2 + HIT) {
        return { index: i, mode: 'move' };
      }
    } else if (d.type === 'structure') {
      for (let j = 0; j < d.points.length - 1; j++) {
        const s1 = pointToScreen(d.points[j]);
        const s2 = pointToScreen(d.points[j + 1]);
        if (s1 && s2 && distToSegment(mx, my, s1.x, s1.y, s2.x, s2.y) <= HIT) {
          return { index: i, mode: 'move' };
        }
      }
    }
  }
  return null;
}

function drawHandle(x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f1419';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#f59e0b';
  ctx.stroke();
  ctx.restore();
}

function drawStructurePath(points, isSelected, isDraft = false) {
  if (!points.length) return;
  const labels = getStructureLabels(points);
  ctx.save();
  ctx.strokeStyle = isSelected ? '#f59e0b' : '#a78bfa';
  ctx.lineWidth = isSelected ? 3 : 2;
  if (isDraft) ctx.setLineDash([4, 4]);
  ctx.beginPath();
  let started = false;
  const screenPts = [];
  for (let i = 0; i < points.length; i++) {
    const s = pointToScreen(points[i]);
    screenPts.push(s);
    if (!s) continue;
    if (!started) { ctx.moveTo(s.x, s.y); started = true; }
    else { ctx.lineTo(s.x, s.y); }
  }
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < screenPts.length; i++) {
    const s = screenPts[i];
    if (!s) continue;
    if (isSelected) drawHandle(s.x, s.y);
    else {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#c4b5fd';
      ctx.fill();
    }
    const lbl = labels[i];
    if (lbl) {
      const isHigh = lbl === 'HH' || lbl === 'LH' || lbl === 'H';
      ctx.fillStyle = isHigh ? '#34d399' : '#f87171';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, s.x, isHigh ? s.y - 10 : s.y + 18);
    }
  }
  ctx.restore();
}

function formatSignedUsd(value) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const n = Number(value);
  return `${n >= 0 ? '+' : '-'}$${Math.abs(n).toFixed(2)}`;
}

function getDraggedLineResultText(key, price) {
  const activeRow = journalEntries.find((item) => item.id === activeJournalId) || journalEntries[0];
  if (activeRow && Number.isFinite(Number(activeRow.entry)) && Number(activeRow.entry) > 0) {
    const tempRow = { ...activeRow, [key]: price };
    if (key === 'tp') tempRow.outcome = 'tp';
    if (key === 'sl') tempRow.outcome = 'sl';
    if (key === 'entry') tempRow.outcome = 'open';
    const pnl = calcRowLivePnl(tempRow, key === 'entry' ? { close: price } : currentBar);
    const formatted = formatSignedUsd(pnl);
    if (formatted) return formatted;
  }
  if (key === 'tp' && outRewardUsd?.textContent) return `+${outRewardUsd.textContent}`;
  if (key === 'sl' && outRiskUsd?.textContent) return `-${outRiskUsd.textContent}`;
  return null;
}

function drawTradeLines() {
  if (!showTradeLines) return;
  const rows = [
    { key: 'tp', label: 'TP', price: tradeSetup.tp, color: '#089981' },
    { key: 'entry', label: 'ENTRY', price: tradeSetup.entry, color: '#38bdf8' },
    { key: 'sl', label: 'SL', price: tradeSetup.sl, color: '#f23645' },
  ];
  const isDraggingLine = dragState && dragState.mode === 'trade-line';

  for (const r of rows) {
    if (r.price == null || !Number.isFinite(r.price)) continue;
    const y = candleSeries.priceToCoordinate(r.price);
    if (y == null) continue;
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.key === 'entry' ? 1.5 : 2;
    ctx.setLineDash(r.key === 'entry' ? [4, 4] : []);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
    ctx.setLineDash([]);

    const tag = `${r.label} ${r.price.toFixed(2)}`;
    ctx.font = 'bold 11px sans-serif';
    const w = ctx.measureText(tag).width + 14;
    const x = Math.max(8, canvas.width - w - 12);
    ctx.fillStyle = r.color;
    ctx.fillRect(x, y - 10, w, 20);
    ctx.fillStyle = '#0f1419';
    ctx.fillText(tag, x + 7, y + 4);

    if (isDraggingLine && (r.key === 'tp' || r.key === 'sl')) {
      const resultText = getDraggedLineResultText(r.key, r.price);
      if (resultText) {
        const pillW = ctx.measureText(resultText).width + 14;
        const pillX = Math.max(8, x - pillW - 6);
        const isPos = resultText.startsWith('+');
        ctx.fillStyle = '#0f1419';
        ctx.fillRect(pillX, y - 10, pillW, 20);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = isPos ? '#089981' : '#f23645';
        ctx.strokeRect(pillX, y - 10, pillW, 20);
        ctx.fillStyle = isPos ? '#34d399' : '#f87171';
        ctx.fillText(resultText, pillX + 7, y + 4);
      }
    }
    ctx.restore();
  }
}

function renderDrawings() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawings.forEach((d, idx) => {
    const isSel = idx === selectedIndex;
    if (d.type === 'hline') {
      const y = candleSeries.priceToCoordinate(d.price);
      if (y == null) return;
      ctx.save();
      ctx.strokeStyle = isSel ? '#f59e0b' : '#eab308';
      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = isSel ? '#f59e0b' : '#eab308';
      ctx.font = '11px sans-serif';
      ctx.fillText(d.price.toFixed(2), 8, y - 5);
      ctx.restore();
    } else if (d.type === 'trend') {
      const s1 = pointToScreen(d.p1);
      const s2 = pointToScreen(d.p2);
      if (!s1 || !s2) return;
      ctx.save();
      ctx.strokeStyle = isSel ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = isSel ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
      ctx.restore();
      if (isSel) { drawHandle(s1.x, s1.y); drawHandle(s2.x, s2.y); }
    } else if (d.type === 'fvg') {
      const s1 = pointToScreen(d.p1);
      const s2 = pointToScreen(d.p2);
      if (!s1 || !s2) return;
      const x = Math.min(s1.x, s2.x);
      const y = Math.min(s1.y, s2.y);
      const w = Math.abs(s2.x - s1.x);
      const h = Math.abs(s2.y - s1.y);
      ctx.save();
      ctx.fillStyle = isSel ? 'rgba(245, 158, 11, 0.22)' : 'rgba(8, 153, 129, 0.20)';
      ctx.strokeStyle = isSel ? '#f59e0b' : '#089981';
      ctx.lineWidth = isSel ? 2 : 1.2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      if (d.label) {
        ctx.fillStyle = '#e6edf3';
        ctx.font = '12px sans-serif';
        ctx.fillText(d.label, x + 6, y + 16);
      }
      ctx.restore();
      if (isSel) { drawHandle(s1.x, s1.y); drawHandle(s2.x, s2.y); }
    } else if (d.type === 'structure') {
      drawStructurePath(d.points, isSel, false);
    }
  });

  if (draftStart && hoverPoint && (activeTool === 'trend' || activeTool === 'fvg')) {
    const s1 = pointToScreen(draftStart);
    const s2 = pointToScreen(hoverPoint);
    if (s1 && s2) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      if (activeTool === 'trend') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
      } else {
        const x = Math.min(s1.x, s2.x);
        const y = Math.min(s1.y, s2.y);
        ctx.fillStyle = 'rgba(8, 153, 129, 0.14)';
        ctx.strokeStyle = '#089981';
        ctx.fillRect(x, y, Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y));
        ctx.strokeRect(x, y, Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y));
      }
      ctx.restore();
    }
  }
  if (activeTool === 'structure' && draftPoints.length > 0) {
    drawStructurePath(hoverPoint ? [...draftPoints, hoverPoint] : draftPoints, false, true);
  }
  drawTradeLines();
}

function finishStructurePath() {
  if (draftPoints.length >= 2) {
    drawings.push({ type: 'structure', points: [...draftPoints] });
    saveDrawings();
    activateCursorTool();
  } else {
    draftPoints = [];
    hoverPoint = null;
  }
  scheduleRenderDrawings();
}

function deleteSelected() {
  if (selectedIndex >= 0 && selectedIndex < drawings.length) {
    drawings.splice(selectedIndex, 1);
    selectedIndex = -1;
    saveDrawings();
    scheduleRenderDrawings();
  }
}

chart.timeScale().subscribeVisibleLogicalRangeChange(scheduleRenderDrawings);

chartEl.addEventListener('mousemove', (e) => {
  if (activeTool !== 'cursor' || dragState || isPanningChart) return;
  const rect = chartEl.getBoundingClientRect();
  const hit = findHit(e.clientX - rect.left, e.clientY - rect.top);

  const nextPe = hit ? 'auto' : 'none';
  if (canvas.style.pointerEvents !== nextPe) canvas.style.pointerEvents = nextPe;

  const nextCursor = !hit
    ? 'default'
    : hit.mode === 'trade-line'
      ? 'ns-resize'
      : hit.mode === 'handle'
        ? 'grab'
        : 'move';
  if (canvas.style.cursor !== nextCursor) canvas.style.cursor = nextCursor;
});

chartEl.addEventListener('mousedown', (e) => {
  if (activeTool !== 'cursor' || dragState || e.button !== 0) return;
  const rect = chartEl.getBoundingClientRect();
  const hit = findHit(e.clientX - rect.left, e.clientY - rect.top);
  if (!hit) {
    if (selectedIndex !== -1) {
      selectedIndex = -1;
      scheduleRenderDrawings();
    }
    canvas.style.pointerEvents = 'none';
    isPanningChart = true;
  }
});

drawButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (activeTool === 'structure' && draftPoints.length >= 2) finishStructurePath();
    drawButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTool = btn.dataset.tool;
    draftStart = null;
    draftPoints = [];
    hoverPoint = null;
    dragState = null;
    canvas.style.pointerEvents = activeTool === 'cursor' ? 'none' : 'auto';
    canvas.style.cursor = activeTool === 'cursor' ? 'default' : 'crosshair';
    scheduleRenderDrawings();
  });
});

deleteSelectedBtn.addEventListener('click', deleteSelected);
clearBtn.addEventListener('click', () => {
  drawings = [];
  selectedIndex = -1;
  draftStart = null;
  draftPoints = [];
  hoverPoint = null;
  dragState = null;
  saveDrawings();
  scheduleRenderDrawings();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) deleteSelected();
  } else if (e.key === 'Escape') {
    if (activeTool === 'structure') finishStructurePath();
    draftStart = null;
    hoverPoint = null;
    selectedIndex = -1;
    dragState = null;
    scheduleRenderDrawings();
  }
});

canvas.addEventListener('wheel', (e) => {
  const ts = chart.timeScale();
  const range = ts.getVisibleLogicalRange();
  if (!range) return;
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, canvas.width)));
  const span = range.to - range.from;
  const nextSpan = Math.max(5, Math.min(1500, span * (e.deltaY < 0 ? 0.85 : 1.18)));
  const anchor = range.from + span * ratio;
  ts.setVisibleLogicalRange({ from: anchor - nextSpan * ratio, to: anchor + nextSpan * (1 - ratio) });
  scheduleRenderDrawings();
}, { passive: false });

canvas.addEventListener('mousedown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const pt = screenToPoint(mx, my);
  if (!pt) return;

  if (activeTool === 'cursor') {
    const hit = findHit(mx, my);
    if (!hit) {
      selectedIndex = -1;
      dragState = null;
      canvas.style.pointerEvents = 'none';
      scheduleRenderDrawings();
      return;
    }

    if (hit.mode === 'trade-line') {
      dragState = { mode: 'trade-line', handleKey: hit.handleKey };
      canvas.style.cursor = 'ns-resize';
      return;
    }

    selectedIndex = hit.index;
    dragState = {
      mode: hit.mode,
      index: hit.index,
      handleKey: hit.handleKey,
      startPt: pt,
      origDrawing: cloneDrawing(drawings[hit.index]),
    };
    canvas.style.cursor = hit.mode === 'handle' ? 'grabbing' : 'move';
    scheduleRenderDrawings();
    return;
  }

  if (activeTool === 'hline') {
    drawings.push({ type: 'hline', price: pt.price });
    saveDrawings();
    activateCursorTool();
    scheduleRenderDrawings();
  } else if (activeTool === 'trend') {
    if (!draftStart) draftStart = pt;
    else {
      drawings.push({ type: 'trend', p1: draftStart, p2: pt });
      saveDrawings();
      activateCursorTool();
      scheduleRenderDrawings();
    }
  } else if (activeTool === 'structure') {
    draftPoints.push(pt);
    scheduleRenderDrawings();
  } else if (activeTool === 'fvg') {
    if (!draftStart) draftStart = pt;
    else {
      const label = prompt('Enter label for this box (leave empty for none):', '');
      drawings.push({ type: 'fvg', p1: draftStart, p2: pt, label: label ? label.trim() : '' });
      saveDrawings();
      activateCursorTool();
      scheduleRenderDrawings();
    }
  }
});

window.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();

  if (dragState && dragState.mode === 'trade-line') {
    const price = candleSeries.coordinateToPrice(e.clientY - rect.top);
    if (price != null && Number.isFinite(price)) {
      const rounded = Number(price.toFixed(2));
      tradeSetup[dragState.handleKey] = rounded;
      if (dragState.handleKey === 'entry') calcEntry.value = rounded.toFixed(2);
      if (dragState.handleKey === 'sl') calcSl.value = rounded.toFixed(2);
      if (dragState.handleKey === 'tp') calcTp.value = rounded.toFixed(2);
      updatePipCalculator();
      syncActiveRowFromTradeLines(false);
      scheduleRenderDrawings();
    }
    return;
  }

  const pt = screenToPoint(e.clientX - rect.left, e.clientY - rect.top);
  if (dragState && pt) {
    const d = drawings[dragState.index];
    const orig = dragState.origDrawing;
    const dLogical = pt.logical - dragState.startPt.logical;
    const dPrice = pt.price - dragState.startPt.price;
    if (dragState.mode === 'handle') {
      if (d.type === 'trend' || d.type === 'fvg') d[dragState.handleKey] = { logical: pt.logical, price: pt.price };
      else if (d.type === 'structure') d.points[dragState.handleKey] = { logical: pt.logical, price: pt.price };
    } else if (dragState.mode === 'move') {
      if (d.type === 'hline') d.price = orig.price + dPrice;
      else if (d.type === 'trend' || d.type === 'fvg') {
        d.p1 = { logical: orig.p1.logical + dLogical, price: orig.p1.price + dPrice };
        d.p2 = { logical: orig.p2.logical + dLogical, price: orig.p2.price + dPrice };
      } else if (d.type === 'structure') {
        d.points = orig.points.map((p) => ({ logical: p.logical + dLogical, price: p.price + dPrice }));
      }
    }
    scheduleRenderDrawings();
    return;
  }
  if ((draftStart || draftPoints.length > 0) && pt) {
    hoverPoint = pt;
    scheduleRenderDrawings();
  }
});

function releaseOverlayDrag() {
  isPanningChart = false;
  if (!dragState) return;
  if (dragState.mode === 'trade-line') {
    saveChartSettings();
    syncActiveRowFromTradeLines(true);
  } else {
    saveDrawings();
  }
  dragState = null;
  if (activeTool === 'cursor') {
    canvas.style.pointerEvents = 'none';
    canvas.style.cursor = 'default';
  }
  scheduleRenderDrawings();
}

window.addEventListener('mouseup', releaseOverlayDrag);
window.addEventListener('blur', releaseOverlayDrag);
canvas.addEventListener('dblclick', () => {
  if (activeTool === 'structure') finishStructurePath();
});

// JSON Export / Import
function exportDrawingsJson() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    drawings,
    tradeSetup,
    pivotSettings: { show15mPivots, show4hPivots, showDailyPivots, showWeeklyPivots, showTradeLines },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `paxg-drawings-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function isValidDrawingsArray(arr) {
  return Array.isArray(arr) && arr.every((d) => d && ['hline', 'trend', 'fvg', 'structure'].includes(d.type));
}

async function importDrawingsJson(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const incoming = Array.isArray(parsed) ? parsed : parsed?.drawings;
    if (!isValidDrawingsArray(incoming)) return alert('Invalid drawings JSON file.');
    drawings = JSON.parse(JSON.stringify(incoming));
    selectedIndex = -1;
    if (parsed && !Array.isArray(parsed)) {
      if (parsed.tradeSetup) {
        tradeSetup = {
          entry: parsed.tradeSetup.entry ?? tradeSetup.entry,
          sl: parsed.tradeSetup.sl ?? tradeSetup.sl,
          tp: parsed.tradeSetup.tp ?? tradeSetup.tp,
        };
        if (tradeSetup.entry != null) calcEntry.value = Number(tradeSetup.entry).toFixed(2);
        if (tradeSetup.sl != null) calcSl.value = Number(tradeSetup.sl).toFixed(2);
        if (tradeSetup.tp != null) calcTp.value = Number(tradeSetup.tp).toFixed(2);
      }
      const p = parsed.pivotSettings;
      if (p) {
        if (typeof p.show15mPivots === 'boolean') show15mPivots = p.show15mPivots;
        if (typeof p.show4hPivots === 'boolean') show4hPivots = p.show4hPivots;
        if (typeof p.showDailyPivots === 'boolean') showDailyPivots = p.showDailyPivots;
        if (typeof p.showWeeklyPivots === 'boolean') showWeeklyPivots = p.showWeeklyPivots;
        if (typeof p.showTradeLines === 'boolean') showTradeLines = p.showTradeLines;
        m15PivotsBtn.classList.toggle('active', show15mPivots);
        h4PivotsBtn.classList.toggle('active', show4hPivots);
        dailyPivotsBtn.classList.toggle('active', showDailyPivots);
        weeklyPivotsBtn.classList.toggle('active', showWeeklyPivots);
        calcLinesBtn.classList.toggle('active', showTradeLines);
      }
    }
    saveDrawings();
    saveChartSettings();
    updatePipCalculator();
    renderPivots(getActiveCandles());
    scheduleRenderDrawings();
  } catch {
    alert('Could not read JSON backup.');
  } finally {
    importDrawingsFile.value = '';
  }
}

exportDrawingsBtn.addEventListener('click', exportDrawingsJson);
importDrawingsBtn.addEventListener('click', () => importDrawingsFile.click());
importDrawingsFile.addEventListener('change', (e) => importDrawingsJson(e.target.files?.[0]));

// Full-Area PNG Snapshot
function drawRoundedRect(ctx2d, x, y, w, h, r) {
  ctx2d.beginPath();
  ctx2d.moveTo(x + r, y);
  ctx2d.arcTo(x + w, y, x + w, y + h, r);
  ctx2d.arcTo(x + w, y + h, x, y + h, r);
  ctx2d.arcTo(x, y + h, x, y, r);
  ctx2d.arcTo(x, y, x + w, y, r);
  ctx2d.closePath();
}

function drawCalcPanelToSnapshot(octx, chartW) {
  if (!calcPanel || calcPanel.style.display === 'none') return;
  const rect = calcPanel.getBoundingClientRect();
  const wrapRect = document.querySelector('.chart-wrap').getBoundingClientRect();
  const scale = chartW / Math.max(1, wrapRect.width);
  const x = (rect.left - wrapRect.left) * scale;
  const y = (rect.top - wrapRect.top) * scale;
  const w = rect.width * scale;
  const h = rect.height * scale;
  octx.save();
  drawRoundedRect(octx, x, y, w, h, 8 * scale);
  octx.fillStyle = '#131922';
  octx.fill();
  octx.lineWidth = 1.5;
  octx.strokeStyle = '#2d3948';
  octx.stroke();
  octx.fillStyle = '#e6edf3';
  octx.font = `600 ${Math.round(13 * scale)}px sans-serif`;
  octx.fillText('Pip / Lot Calculator', x + 12 * scale, y + 22 * scale);
  const rows = [
    ['Instrument', calcPair?.selectedOptions?.[0]?.text || 'XAUUSD / PAXG'],
    ['Balance ($)', calcBalance?.value || '0'],
    ['Risk (%)', calcRiskPct?.value || '0'],
    ['Entry', calcEntry?.value || '-'],
    ['SL', calcSl?.value || '-'],
    ['TP', calcTp?.value || '-'],
    ['Risk ($)', outRiskUsd?.textContent || '$0.00'],
    ['Reward ($)', outRewardUsd?.textContent || '$0.00'],
    ['R:R', outRr?.textContent || '0.0R'],
    ['Lot Size', outLots?.textContent || '0.00'],
  ];
  octx.font = `${Math.round(11.5 * scale)}px sans-serif`;
  rows.forEach(([k, v], i) => {
    const ry = y + (44 + i * 18) * scale;
    octx.fillStyle = '#9aa4b2';
    octx.fillText(k, x + 12 * scale, ry);
    octx.fillStyle = '#e6edf3';
    octx.textAlign = 'right';
    octx.fillText(String(v), x + w - 12 * scale, ry);
    octx.textAlign = 'left';
  });
  octx.restore();
}

function drawJournalDrawerToSnapshot(octx, outW, chartH, journalH) {
  if (!journalDrawer || journalDrawer.style.display === 'none' || journalH <= 0) return;
  octx.save();
  octx.fillStyle = '#131922';
  octx.fillRect(0, chartH, outW, journalH);
  octx.fillStyle = '#e6edf3';
  octx.font = '600 13px sans-serif';
  octx.fillText(`Trade Journal (${journalEntries.length} trades)  ${journalStats.textContent}`, 14, chartH + 22);
  const cols = ['Time', 'Mode', 'TF', 'Side', 'Entry', 'SL', 'TP', 'Lots', 'Tag', 'Live', 'Outcome', 'Result ($)'];
  const colW = outW / cols.length;
  octx.fillStyle = '#0f1419';
  octx.fillRect(0, chartH + 32, outW, 24);
  octx.fillStyle = '#9aa4b2';
  octx.font = '600 11px sans-serif';
  cols.forEach((c, idx) => octx.fillText(c, 8 + idx * colW, chartH + 48));
  journalEntries.slice(0, 5).forEach((r, idx) => {
    const ry = chartH + 74 + idx * 22;
    if (ry > chartH + journalH - 8) return;
    const vals = [
      r.timestamp, r.mode, r.tf, r.side,
      Number(r.entry || 0).toFixed(2),
      r.sl != null ? Number(r.sl).toFixed(2) : '-',
      r.tp != null ? Number(r.tp).toFixed(2) : '-',
      Number(r.lots || 0).toFixed(2),
      r.tag || '-',
      currentBar ? Number(currentBar.close).toFixed(2) : '-',
      (r.outcome || 'open').toUpperCase(),
      r.pnl != null ? Number(r.pnl).toFixed(2) : '-',
    ];
    vals.forEach((v, cIdx) => {
      octx.fillStyle = cIdx === 3 ? (v === 'BUY' ? '#089981' : '#f23645') : '#e6edf3';
      octx.fillText(String(v), 8 + cIdx * colW, ry);
    });
  });
  octx.restore();
}

function downloadChartSnapshot() {
  const chartCanvas = chart.takeScreenshot();
  if (!chartCanvas) return;
  const wrapEl = document.querySelector('.chart-wrap');
  const wrapRect = wrapEl ? wrapEl.getBoundingClientRect() : { width: chartCanvas.width, height: chartCanvas.height };
  const scale = chartCanvas.width / Math.max(1, wrapRect.width);
  const journalOpen = journalDrawer && journalDrawer.style.display !== 'none';
  const journalH = journalOpen ? Math.round(journalDrawer.getBoundingClientRect().height * scale) : 0;
  const out = document.createElement('canvas');
  out.width = chartCanvas.width;
  out.height = chartCanvas.height + journalH;
  const octx = out.getContext('2d');
  octx.drawImage(chartCanvas, 0, 0);
  if (canvas && canvas.width && canvas.height) octx.drawImage(canvas, 0, 0, chartCanvas.width, chartCanvas.height);
  const stamp = `PAXG ${currentTf} | ${mode.toUpperCase()} | ${currentBar ? currentBar.close.toFixed(2) : ''}`;
  octx.save();
  octx.font = '600 12px sans-serif';
  const textW = octx.measureText(stamp).width;
  octx.fillStyle = 'rgba(15, 20, 25, 0.82)';
  octx.fillRect(10, 10, textW + 16, 24);
  octx.fillStyle = '#e6edf3';
  octx.fillText(stamp, 18, 26);
  octx.restore();
  drawCalcPanelToSnapshot(octx, chartCanvas.width);
  drawJournalDrawerToSnapshot(octx, out.width, chartCanvas.height, journalH);
  const link = document.createElement('a');
  link.download = `paxg-full-${currentTf}-${mode}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
}
exportPngBtn.addEventListener('click', downloadChartSnapshot);

// Trade Journal
function loadJournal() {
  try {
    const parsed = JSON.parse(localStorage.getItem(JOURNAL_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function saveJournal() {
  try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(journalEntries)); } catch {}
}

function escapeCsvCell(value) {
  return `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;
}

function calcRowLivePnl(row, bar) {
  const entry = Number(row.entry);
  const lots = Math.max(0.01, Number(row.lots) || 0.01);
  if (!Number.isFinite(entry) || entry <= 0) return null;

  const outcome = row.outcome || 'open';
  const dir = row.side === 'SELL' ? -1 : 1;
  const pair = calcPair?.value || 'gold';

  let refPrice = null;
  if (outcome === 'tp' && row.tp != null && row.tp !== '' && Number(row.tp) > 1) {
    refPrice = Number(row.tp);
  } else if (outcome === 'sl' && row.sl != null && row.sl !== '' && Number(row.sl) > 1) {
    refPrice = Number(row.sl);
  } else if (bar && Number.isFinite(bar.close)) {
    refPrice = Number(bar.close);
  }
  if (refPrice == null || !Number.isFinite(refPrice)) return null;

  const diff = (refPrice - entry) * dir;
  if (pair === 'gold') return Number((diff * 100 * lots).toFixed(2));
  const pipSize = pair === 'jpy' ? 0.01 : 0.0001;
  const pipValPerLot = pair === 'jpy' ? 1000 / entry : 10;
  return Number(((diff / pipSize) * pipValPerLot * lots).toFixed(2));
}

function syncJournalLivePrices() {
  const liveClose = currentBar && Number.isFinite(currentBar.close) ? Number(currentBar.close) : null;
  journalTbody.querySelectorAll('tr').forEach((tr) => {
    const liveCell = tr.querySelector('.journal-live-price');
    if (!liveCell) return;
    const row = journalEntries.find((item) => item.id === tr.dataset.rowId);
    if (!row || liveClose == null) {
      liveCell.textContent = '-';
      return;
    }
    liveCell.textContent = liveClose.toFixed(2);
    const entry = Number(row.entry);
    if (Number.isFinite(entry) && entry > 0) {
      const isFavorable = row.side === 'SELL' ? liveClose < entry : liveClose > entry;
      liveCell.style.color = liveClose === entry ? '#9aa4b2' : isFavorable ? '#089981' : '#f23645';
    }
  });
}

function flashReopenedRow(rowId) {
  const tr = journalTbody.querySelector(`tr[data-row-id="${rowId}"]`);
  if (!tr) return;
  tr.classList.remove('journal-row-reopened');
  void tr.offsetWidth;
  tr.classList.add('journal-row-reopened');
  window.setTimeout(() => tr.classList.remove('journal-row-reopened'), 1450);
}

function reopenTradeOnLevelChange(row, outcomeEl, pnlEl) {
  const wasClosed = row.outcome === 'tp' || row.outcome === 'sl';
  if (!wasClosed) return false;
  row.outcome = 'open';
  if (outcomeEl) outcomeEl.value = 'open';
  const livePnl = calcRowLivePnl(row, currentBar);
  if (livePnl != null) {
    row.pnl = livePnl;
    if (pnlEl) pnlEl.value = livePnl.toFixed(2);
  }
  reopenedRowId = row.id;
  return true;
}

function syncActiveRowFromTradeLines(persist = false) {
  const activeRow = journalEntries.find((item) => item.id === activeJournalId) || journalEntries[0];
  if (!activeRow) return;
  activeJournalId = activeRow.id;

  if (Number.isFinite(tradeSetup.entry) && tradeSetup.entry > 1) {
    activeRow.entry = Number(tradeSetup.entry.toFixed(2));
  }
  if (Number.isFinite(tradeSetup.sl) && tradeSetup.sl > 1) {
    activeRow.sl = Number(tradeSetup.sl.toFixed(2));
  }
  if (Number.isFinite(tradeSetup.tp) && tradeSetup.tp > 1) {
    activeRow.tp = Number(tradeSetup.tp.toFixed(2));
  }

  if (activeRow.outcome === 'tp' || activeRow.outcome === 'sl') {
    activeRow.outcome = 'open';
  }
  activeRow.pnl = calcRowLivePnl(activeRow, currentBar);

  const tr = journalTbody.querySelector(`tr[data-row-id="${activeRow.id}"]`);
  if (tr) {
    const controls = tr.querySelectorAll('input, select');
    const [, , , entryEl, slEl, tpEl, , , , , outcomeEl, pnlEl] = controls;
    if (entryEl && document.activeElement !== entryEl && activeRow.entry != null) {
      entryEl.value = Number(activeRow.entry).toFixed(2);
    }
    if (slEl && document.activeElement !== slEl && activeRow.sl != null) {
      slEl.value = Number(activeRow.sl).toFixed(2);
    }
    if (tpEl && document.activeElement !== tpEl && activeRow.tp != null) {
      tpEl.value = Number(activeRow.tp).toFixed(2);
    }
    if (outcomeEl && document.activeElement !== outcomeEl) {
      outcomeEl.value = activeRow.outcome;
    }
    if (pnlEl && document.activeElement !== pnlEl && activeRow.pnl != null) {
      pnlEl.value = Number(activeRow.pnl).toFixed(2);
    }
  }

  updateJournalStats();

  if (persist) {
    saveJournal();
    renderJournal();
  }
}

function tickJournalEverySecond() {
  syncJournalLivePrices();
  if (!currentBar || !journalEntries.length) return;

  let changed = false;
  let closedNow = false;

  journalEntries.forEach((row) => {
    const outcome = row.outcome || 'open';
    if (outcome !== 'open') return;

    const entry = Number(row.entry);
    if (!Number.isFinite(entry) || entry <= 0) return;

    const isBuy = row.side !== 'SELL';
    const sl = row.sl != null && row.sl !== '' ? Number(row.sl) : null;
    const tp = row.tp != null && row.tp !== '' ? Number(row.tp) : null;

    const validSl = sl != null && Number.isFinite(sl) && sl > 1 && Math.abs(sl - entry) >= 0.05;
    const validTp = tp != null && Number.isFinite(tp) && tp > 1 && Math.abs(tp - entry) >= 0.05;

    const hitSl = validSl && (isBuy ? currentBar.low <= sl : currentBar.high >= sl);
    const hitTp = validTp && (isBuy ? currentBar.high >= tp : currentBar.low <= tp);

    if (hitSl) {
      row.outcome = 'sl';
      row.pnl = calcRowLivePnl(row, currentBar);
      changed = true;
      closedNow = true;
      return;
    }

    if (hitTp) {
      row.outcome = 'tp';
      row.pnl = calcRowLivePnl(row, currentBar);
      changed = true;
      closedNow = true;
      return;
    }

    const nextPnl = calcRowLivePnl(row, currentBar);
    if (nextPnl != null && nextPnl !== row.pnl) {
      row.pnl = nextPnl;
      changed = true;
    }
  });

  if (!changed) return;

  saveJournal();
  if (closedNow) {
    renderJournal();
    return;
  }

  updateJournalStats();
  journalTbody.querySelectorAll('tr').forEach((tr) => {
    const row = journalEntries.find((item) => item.id === tr.dataset.rowId);
    if (!row || (row.outcome || 'open') !== 'open') return;
    const pnlInput = tr.querySelector('.journal-pnl-input');
    if (pnlInput && document.activeElement !== pnlInput && row.pnl != null) {
      pnlInput.value = Number(row.pnl).toFixed(2);
    }
  });
}

function updateJournalStats() {
  const closed = journalEntries.filter(
    (r) => (r.outcome === 'tp' || r.outcome === 'sl') && typeof r.pnl === 'number' && Number.isFinite(r.pnl)
  );
  const wins = closed.filter((r) => r.pnl > 0).length;
  const totalPnl = closed.reduce((sum, r) => sum + r.pnl, 0);
  const winRate = closed.length ? Math.round((wins / closed.length) * 100) : 0;
  const tagCounts = {};
  journalEntries.forEach((r) => {
    const t = (r.tag || '').trim();
    if (t) tagCounts[t] = (tagCounts[t] || 0) + 1;
  });
  const topTag = Object.entries(tagCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  journalStats.textContent = `Win: ${winRate}% (${closed.length} closed) | P&L: $${totalPnl.toFixed(2)}${topTag ? ` | Top Tag: ${topTag}` : ''}`;
}

function initTradeLinesForRow(row) {
  if (!row) return;
  const basePrice = Number.isFinite(Number(row.entry)) && Number(row.entry) > 1
    ? Number(row.entry)
    : (currentBar && Number.isFinite(currentBar.close) ? Number(currentBar.close) : 3583.61);
  const isBuy = row.side !== 'SELL';
  const pair = calcPair?.value || 'gold';
  const offset = pair === 'gold' ? 10 : pair === 'jpy' ? 0.5 : 0.005;

  const entry = Number(basePrice.toFixed(2));
  const rawSl = Number(row.sl);
  const rawTp = Number(row.tp);
  const validSl = row.sl != null && Number.isFinite(rawSl) && rawSl > 1 && (isBuy ? rawSl < entry : rawSl > entry);
  const validTp = row.tp != null && Number.isFinite(rawTp) && rawTp > 1 && (isBuy ? rawTp > entry : rawTp < entry);

  const sl = validSl ? Number(rawSl.toFixed(2)) : Number((isBuy ? entry - offset : entry + offset).toFixed(2));
  const tp = validTp ? Number(rawTp.toFixed(2)) : Number((isBuy ? entry + offset * 2 : entry - offset * 2).toFixed(2));

  row.entry = entry;
  row.sl = sl;
  row.tp = tp;

  tradeSetup = { entry, sl, tp };
  calcEntry.value = entry.toFixed(2);
  calcSl.value = sl.toFixed(2);
  calcTp.value = tp.toFixed(2);

  showTradeLines = true;
  if (calcLinesBtn) calcLinesBtn.classList.add('active');

  saveChartSettings();
  updatePipCalculator();
  scheduleRenderDrawings();
}

function createJournalTrade(side, entryPrice) {
  const normalizedSide = side === 'SELL' ? 'SELL' : 'BUY';
  const safeEntry = Number.isFinite(Number(entryPrice)) && Number(entryPrice) > 1
    ? Number(entryPrice)
    : (currentBar && Number.isFinite(currentBar.close) ? Number(currentBar.close) : 3583.61);
  const baseTime = currentBar ? currentBar.time : Math.floor(Date.now() / 1000);

  const row = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date(baseTime * 1000).toISOString().replace('T', ' ').slice(0, 16),
    mode: mode === 'replay' ? 'Replay' : 'Live',
    tf: currentTf,
    side: normalizedSide,
    entry: Number(safeEntry.toFixed(2)),
    sl: null,
    tp: null,
    lots: Math.max(0.01, Number(outLots?.textContent) || 0.01),
    tag: '',
    notes: '',
    lesson: '',
    outcome: 'open',
    pnl: null,
  };
  row.pnl = calcRowLivePnl(row, currentBar);
  return row;
}

function addManualJournalRow() {
  const basePrice = currentBar && Number.isFinite(currentBar.close) ? Number(currentBar.close) : 3583.61;
  const newEntry = createJournalTrade('BUY', basePrice);
  journalEntries.unshift(newEntry);
  activeJournalId = newEntry.id;

  initTradeLinesForRow(newEntry);
  newEntry.pnl = calcRowLivePnl(newEntry, currentBar);

  saveJournal();
  renderJournal();
  const wrap = document.querySelector('.journal-table-wrap');
  if (wrap) wrap.scrollLeft = 0;
}

function logTradeToJournal(side) {
  if (!currentBar) return;
  const newEntry = createJournalTrade(side === 'buy' ? 'BUY' : 'SELL', currentBar.close);
  journalEntries.unshift(newEntry);
  activeJournalId = newEntry.id;

  initTradeLinesForRow(newEntry);
  newEntry.pnl = calcRowLivePnl(newEntry, currentBar);

  saveJournal();
  renderJournal();
  const wrap = document.querySelector('.journal-table-wrap');
  if (wrap) wrap.scrollLeft = 0;
}

function renderJournal() {
  journalCount.textContent = `${journalEntries.length} ${journalEntries.length === 1 ? 'trade' : 'trades'}`;
  updateJournalStats();
  journalTbody.innerHTML = '';

  const livePriceText = currentBar && Number.isFinite(currentBar.close)
    ? Number(currentBar.close).toFixed(2)
    : '-';

  journalEntries.forEach((row) => {
    const displayPnl = row.pnl != null ? row.pnl : calcRowLivePnl(row, currentBar);
    const tr = document.createElement('tr');
    tr.dataset.rowId = row.id;
    tr.style.background = row.id === activeJournalId ? 'rgba(37, 99, 235, 0.16)' : '';
    tr.innerHTML = `
      <td><input type="text" class="journal-tag-input" value="${row.timestamp ?? ''}" /></td>
      <td>${row.mode}</td>
      <td><input type="text" class="journal-cell-num" style="width:44px;" value="${row.tf ?? ''}" /></td>
      <td>
        <select class="journal-cell-select" style="color:${row.side === 'BUY' ? '#089981' : '#f23645'};font-weight:600;">
          <option value="BUY" ${row.side === 'BUY' ? 'selected' : ''}>BUY</option>
          <option value="SELL" ${row.side === 'SELL' ? 'selected' : ''}>SELL</option>
        </select>
      </td>
      <td><input type="number" step="0.01" class="journal-cell-num" value="${row.entry ?? ''}" /></td>
      <td><input type="number" step="0.01" class="journal-cell-num" value="${row.sl ?? ''}" placeholder="-" /></td>
      <td><input type="number" step="0.01" class="journal-cell-num" value="${row.tp ?? ''}" placeholder="-" /></td>
      <td><input type="number" step="0.01" class="journal-cell-num" style="width:54px;" value="${row.lots ?? 0.01}" /></td>
      <td><input type="text" class="journal-tag-input" value="${row.tag ?? ''}" placeholder="e.g. FVG" list="journal-tag-list" /></td>
      <td><input type="text" class="journal-notes-input" value="${row.notes ?? ''}" placeholder="Setup & context..." /></td>
      <td><input type="text" class="journal-lesson-input" value="${row.lesson ?? ''}" placeholder="What I learned..." /></td>
      <td class="journal-live-price">${livePriceText}</td>
      <td>
        <select class="journal-cell-select">
          <option value="open" ${(row.outcome ?? 'open') === 'open' ? 'selected' : ''}>Open</option>
          <option value="tp" ${row.outcome === 'tp' ? 'selected' : ''}>TP</option>
          <option value="sl" ${row.outcome === 'sl' ? 'selected' : ''}>SL</option>
        </select>
      </td>
      <td><input type="number" step="0.01" class="journal-pnl-input" value="${displayPnl ?? ''}" placeholder="0.00" /></td>
      <td><button class="btn journal-del-btn" type="button">✕</button></td>
    `;

    tr.addEventListener('click', (e) => {
      if (['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName)) return;
      activeJournalId = row.id;
      tradeSetup = {
        entry: Number(row.entry) || tradeSetup.entry,
        sl: row.sl != null && Number(row.sl) > 1 ? Number(row.sl) : tradeSetup.sl,
        tp: row.tp != null && Number(row.tp) > 1 ? Number(row.tp) : tradeSetup.tp,
      };
      if (tradeSetup.entry != null) calcEntry.value = Number(tradeSetup.entry).toFixed(2);
      if (tradeSetup.sl != null) calcSl.value = Number(tradeSetup.sl).toFixed(2);
      if (tradeSetup.tp != null) calcTp.value = Number(tradeSetup.tp).toFixed(2);
      showTradeLines = true;
      if (calcLinesBtn) calcLinesBtn.classList.add('active');
      saveChartSettings();
      updatePipCalculator();
      renderJournal();
      scheduleRenderDrawings();
    });

    const [timeEl, tfEl, sideEl, entryEl, slEl, tpEl, lotsEl, tagEl, notesEl, lessonEl, outcomeEl, pnlEl] =
      tr.querySelectorAll('input, select');

    const updateRowAutoPnl = () => {
      const autoVal = calcRowLivePnl(row, currentBar);
      if (autoVal != null) {
        row.pnl = autoVal;
        pnlEl.value = autoVal.toFixed(2);
      }
      saveJournal();
      updateJournalStats();
    };

    const handleLevelChange = (field, el) => {
      row[field] = el.value === '' ? null : Number(el.value);
      const reopened = reopenTradeOnLevelChange(row, outcomeEl, pnlEl);
      updateRowAutoPnl();
      if (reopened) {
        renderJournal();
        flashReopenedRow(row.id);
        reopenedRowId = null;
      }
    };

    timeEl.addEventListener('change', () => { row.timestamp = timeEl.value.trim(); saveJournal(); });
    tfEl.addEventListener('change', () => { row.tf = tfEl.value.trim(); saveJournal(); });
    sideEl.addEventListener('change', () => {
      row.side = sideEl.value;
      sideEl.style.color = row.side === 'BUY' ? '#089981' : '#f23645';
      updateRowAutoPnl();
    });
    entryEl.addEventListener('change', () => {
      row.entry = Number(entryEl.value) || 0;
      updateRowAutoPnl();
    });
    slEl.addEventListener('change', () => handleLevelChange('sl', slEl));
    tpEl.addEventListener('change', () => handleLevelChange('tp', tpEl));
    lotsEl.addEventListener('change', () => {
      row.lots = Math.max(0.01, Number(lotsEl.value) || 0.01);
      updateRowAutoPnl();
    });
    tagEl.addEventListener('change', () => { row.tag = tagEl.value.trim(); saveJournal(); updateJournalStats(); });
    notesEl.addEventListener('change', () => { row.notes = notesEl.value.trim(); saveJournal(); });
    lessonEl.addEventListener('change', () => { row.lesson = lessonEl.value.trim(); saveJournal(); });
    outcomeEl.addEventListener('change', () => { row.outcome = outcomeEl.value; updateRowAutoPnl(); });
    pnlEl.addEventListener('change', () => {
      row.pnl = pnlEl.value === '' ? null : Number(pnlEl.value);
      saveJournal();
      updateJournalStats();
    });
    tr.querySelector('.journal-del-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      journalEntries = journalEntries.filter((item) => item.id !== row.id);
      if (activeJournalId === row.id) activeJournalId = journalEntries[0]?.id || null;
      saveJournal();
      renderJournal();
    });

    journalTbody.appendChild(tr);
  });

  syncJournalLivePrices();
}

function exportJournalCsv() {
  const headers = ['Time', 'Mode', 'TF', 'Side', 'Entry', 'SL', 'TP', 'Lots', 'Tag', 'Notes', 'Lesson', 'Live_Price', 'Outcome', 'Result_USD'];
  const lines = [headers.join(',')];
  for (const r of journalEntries) {
    lines.push([
      escapeCsvCell(r.timestamp), escapeCsvCell(r.mode), escapeCsvCell(r.tf), escapeCsvCell(r.side),
      Number(r.entry || 0).toFixed(2), r.sl != null ? Number(r.sl).toFixed(2) : '', r.tp != null ? Number(r.tp).toFixed(2) : '',
      Number(r.lots || 0).toFixed(2), escapeCsvCell(r.tag ?? ''), escapeCsvCell(r.notes ?? ''), escapeCsvCell(r.lesson ?? ''),
      currentBar ? Number(currentBar.close).toFixed(2) : '',
      escapeCsvCell(r.outcome ?? 'open'), r.pnl != null ? Number(r.pnl).toFixed(2) : '',
    ].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `paxg-trade-journal-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

journalToggleBtn.addEventListener('click', () => {
  const isOpen = journalDrawer.style.display !== 'none';
  journalDrawer.style.display = isOpen ? 'none' : 'flex';
  journalToggleBtn.classList.toggle('active', !isOpen);
  resizeAll();
});
addManualTradeBtn.addEventListener('click', addManualJournalRow);
exportCsvBtn.addEventListener('click', exportJournalCsv);
clearJournalBtn.addEventListener('click', () => {
  journalEntries = [];
  activeJournalId = null;
  saveJournal();
  renderJournal();
});

// Calculator + Draggable SL/TP
function ensureTradeSetup() {
  const base = currentBar ? currentBar.close : 3583.61;
  let changed = false;
  if (tradeSetup.entry == null) { tradeSetup.entry = Number(calcEntry.value) || Number(base.toFixed(2)); changed = true; }
  if (tradeSetup.sl == null) { tradeSetup.sl = Number(calcSl.value) || Number((tradeSetup.entry - 5).toFixed(2)); changed = true; }
  if (tradeSetup.tp == null) { tradeSetup.tp = Number(calcTp.value) || Number((tradeSetup.entry + 10).toFixed(2)); changed = true; }
  if (!calcEntry.value) calcEntry.value = tradeSetup.entry.toFixed(2);
  if (!calcSl.value) calcSl.value = tradeSetup.sl.toFixed(2);
  if (!calcTp.value) calcTp.value = tradeSetup.tp.toFixed(2);
  if (changed) saveChartSettings();
}

function updatePipCalculator() {
  const balance = Math.max(0, Number(calcBalance.value) || 0);
  const riskPct = Math.max(0, Number(calcRiskPct.value) || 0);
  const riskUsd = (balance * riskPct) / 100;
  const entry = Number(calcEntry.value) || (currentBar ? currentBar.close : 0);
  const sl = Number(calcSl.value);
  const tp = Number(calcTp.value);
  const pair = calcPair.value;
  if (entry > 0) tradeSetup.entry = entry;
  if (Number.isFinite(sl) && sl > 0) tradeSetup.sl = sl;
  if (Number.isFinite(tp) && tp > 0) tradeSetup.tp = tp;
  outRiskUsd.textContent = `$${riskUsd.toFixed(2)}`;
  if (!entry || !Number.isFinite(sl) || sl <= 0 || entry === sl) {
    outPips.textContent = '0.0'; outTpPips.textContent = '0.0';
    outRewardUsd.textContent = '$0.00'; outRr.textContent = '0.0R'; outLots.textContent = '0.00';
    return;
  }
  const slDiff = Math.abs(entry - sl);
  const tpDiff = Number.isFinite(tp) && tp > 0 ? Math.abs(tp - entry) : 0;
  let lots = 0.01;
  if (pair === 'gold') {
    lots = Math.max(0.01, Math.floor((riskUsd / (slDiff * 100)) * 100) / 100);
    outPips.textContent = (slDiff / 0.1).toFixed(1);
    outTpPips.textContent = (tpDiff / 0.1).toFixed(1);
    outRewardUsd.textContent = `$${(tpDiff * 100 * lots).toFixed(2)}`;
  } else {
    const pipSize = pair === 'jpy' ? 0.01 : 0.0001;
    const slPips = slDiff / pipSize;
    const tpPips = tpDiff / pipSize;
    const pipValPerLot = pair === 'jpy' ? 1000 / entry : 10;
    lots = Math.max(0.01, Math.floor((riskUsd / (slPips * pipValPerLot)) * 100) / 100);
    outPips.textContent = `${slPips.toFixed(1)}p`;
    outTpPips.textContent = `${tpPips.toFixed(1)}p`;
    outRewardUsd.textContent = `$${(tpPips * pipValPerLot * lots).toFixed(2)}`;
  }
  outLots.textContent = lots.toFixed(2);
  outRr.textContent = slDiff > 0 ? `${(tpDiff / slDiff).toFixed(1)}R` : '0.0R';
}

// Pivots
function clearPivotLines() { for (const line of pivotLines) candleSeries.removePriceLine(line); pivotLines = []; }
function getPeriodKey(unixSec, period) {
  if (period === '15m') return String(Math.floor(unixSec / 900));
  if (period === '4h') return String(Math.floor(unixSec / 14400));
  const d = new Date(unixSec * 1000);
  if (period === 'daily') return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
  return `${monday.getUTCFullYear()}-${monday.getUTCMonth()}-${monday.getUTCDate()}`;
}
function buildPeriodBars(candles, period) {
  const map = new Map(), order = [];
  for (const c of candles) {
    const key = getPeriodKey(c.time, period);
    let bar = map.get(key);
    if (!bar) { bar = { ...c }; map.set(key, bar); order.push(bar); }
    else { bar.high = Math.max(bar.high, c.high); bar.low = Math.min(bar.low, c.low); bar.close = c.close; }
  }
  return order;
}
function calcTraditionalPivots(prevBar) {
  const H = prevBar.high, L = prevBar.low, C = prevBar.close, P = (H + L + C) / 3, range = H - L;
  return [
    { label: 'R3', price: H + 2 * (P - L), color: '#ef4444' },
    { label: 'R2', price: P + range, color: '#f97316' },
    { label: 'R1', price: 2 * P - L, color: '#eab308' },
    { label: 'P', price: P, color: '#38bdf8' },
    { label: 'S1', price: 2 * P - H, color: '#22c55e' },
    { label: 'S2', price: P - range, color: '#10b981' },
    { label: 'S3', price: L - 2 * (H - P), color: '#14b8a6' },
  ];
}
async function fetchAnchorBars(period, anchorTimeSec) {
  const intervalMap = { '15m': '15m', '4h': '4h', daily: '1d', weekly: '1w' };
  const params = new URLSearchParams({ symbol: 'PAXGUSDT', interval: intervalMap[period] || '1d', limit: '5' });
  if (mode === 'replay' && anchorTimeSec) params.set('endTime', String(anchorTimeSec * 1000));
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://api.binance.com/api/v3/klines?${params}`, { signal: controller.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()).map((k) => ({ time: Math.floor(k[0] / 1000), open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]) }));
  } finally { clearTimeout(timer); }
}
async function addPeriodPivotLines(candles, period, prefix, style) {
  let bars = buildPeriodBars(candles, period);
  if (bars.length < 2) { try { bars = await fetchAnchorBars(period, candles[candles.length - 1].time); } catch { return; } }
  if (bars.length < 2) return;
  for (const lvl of calcTraditionalPivots(bars[bars.length - 2])) {
    pivotLines.push(candleSeries.createPriceLine({
      price: Number(lvl.price.toFixed(2)), color: lvl.color, lineWidth: lvl.label === 'P' ? 2 : 1,
      lineStyle: lvl.label === 'P' ? LightweightCharts.LineStyle.Solid : style,
      axisLabelVisible: period === '15m' || lvl.label === 'P', title: `${prefix}${lvl.label}`,
    }));
  }
}
async function renderPivots(candles) {
  const seq = ++pivotRenderSeq;
  clearPivotLines();
  if (!candles || candles.length < 2) return;
  if (show15mPivots && currentTf === '15m') { await addPeriodPivotLines(candles, '15m', '15m ', LightweightCharts.LineStyle.SparseDotted); if (seq !== pivotRenderSeq) return; }
  if (show4hPivots && (currentTf === '15m' || currentTf === '1H')) { await addPeriodPivotLines(candles, '4h', '4H ', LightweightCharts.LineStyle.LargeDashed); if (seq !== pivotRenderSeq) return; }
  if (showDailyPivots) { await addPeriodPivotLines(candles, 'daily', 'D ', LightweightCharts.LineStyle.Dashed); if (seq !== pivotRenderSeq) return; }
  if (showWeeklyPivots) { await addPeriodPivotLines(candles, 'weekly', 'W ', LightweightCharts.LineStyle.Dotted); }
}
function getActiveCandles() { return mode === 'replay' ? replayHistory.slice(0, replayIndex + 1) : loadedCandles; }

// Feed & Replay
function setStatus(text, isOnline) { statusText.textContent = text; statusDot.classList.toggle('live', isOnline); }
function stopFeeds() {
  if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); ws = null; }
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
}
function stopReplayTimer() {
  replayPlaying = false;
  playPauseBtn.textContent = 'Play';
  if (replayTimer) { clearInterval(replayTimer); replayTimer = null; }
}
function toLocalDatetimeValue(unixSec) {
  const d = new Date(unixSec * 1000), pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function syncReplayInputs() {
  if (!replayHistory.length || isEditingReplayDate) return;
  const bar = replayHistory[replayIndex];
  if (bar && document.activeElement !== replayStartDt) replayStartDt.value = toLocalDatetimeValue(bar.time);
}
function renderReplaySlice() {
  if (!replayHistory.length) return;
  const slice = replayHistory.slice(0, replayIndex + 1);
  candleSeries.setData(slice);
  currentBar = { ...slice[slice.length - 1] };
  setStatus(`Replay (${replayIndex + 1}/${replayHistory.length})`, true);
  syncReplayInputs();
  renderPivots(slice);
  scheduleRenderDrawings();
  updatePipCalculator();
  tickJournalEverySecond();
}
function setReplayIndex(targetIdx, fit = false) {
  if (!replayHistory.length) return;
  replayIndex = Math.max(Math.min(9, replayHistory.length - 1), Math.min(replayHistory.length - 1, targetIdx));
  renderReplaySlice();
  if (fit) chart.timeScale().fitContent();
}
function stepReplayForward() {
  if (replayIndex < replayHistory.length - 1) { replayIndex += 1; renderReplaySlice(); }
  else { stopReplayTimer(); setStatus('Replay Finished', true); }
}
function toggleReplayPlay() {
  if (replayPlaying) { stopReplayTimer(); return; }
  if (replayIndex >= replayHistory.length - 1) replayIndex = Math.max(9, Math.min(29, replayHistory.length - 1));
  replayPlaying = true;
  playPauseBtn.textContent = 'Pause';
  replayTimer = setInterval(stepReplayForward, replaySpeeds[replaySpeedIdx]);
}
async function fetchBinanceKlines({ interval, startTime = null, limit = 500 }) {
  const params = new URLSearchParams({ symbol: 'PAXGUSDT', interval, limit: String(limit) });
  if (startTime != null) params.set('startTime', String(startTime));
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://api.binance.com/api/v3/klines?${params}`, { signal: controller.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()).map((k) => ({ time: Math.floor(k[0] / 1000), open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]) }));
  } finally { clearTimeout(timer); }
}
async function fetchReplayFromDate(targetSec) {
  const stepSec = TF_SECONDS[currentTf], lookback = 60;
  setStatus('Fetching history...', true);
  try {
    const candles = await fetchBinanceKlines({ interval: TF_BINANCE[currentTf], startTime: Math.max(0, (targetSec - lookback * stepSec) * 1000), limit: 500 });
    if (!candles.length) throw new Error('Empty');
    replayHistory = candles;
  } catch { replayHistory = generateSampleCandles(currentTf, 300, 3583.61); }
  replayStartDt.min = toLocalDatetimeValue(replayHistory[0].time);
  replayStartDt.max = toLocalDatetimeValue(replayHistory[replayHistory.length - 1].time);
  let bestIdx = Math.min(lookback, replayHistory.length - 1), bestDiff = Math.abs(replayHistory[bestIdx].time - targetSec);
  for (let i = 0; i < replayHistory.length; i++) {
    const diff = Math.abs(replayHistory[i].time - targetSec);
    if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
  }
  setReplayIndex(bestIdx, true);
}
async function jumpToDateReplayStart() {
  if (!replayStartDt.value) return;
  stopReplayTimer();
  const targetSec = Math.floor(new Date(replayStartDt.value).getTime() / 1000);
  if (Number.isNaN(targetSec)) return;
  const inRange = replayHistory.length > 0 && targetSec >= replayHistory[0].time && targetSec <= replayHistory[replayHistory.length - 1].time;
  if (!inRange) { await fetchReplayFromDate(targetSec); return; }
  let bestIdx = 0, bestDiff = Math.abs(replayHistory[0].time - targetSec);
  for (let i = 1; i < replayHistory.length; i++) {
    const diff = Math.abs(replayHistory[i].time - targetSec);
    if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
  }
  setReplayIndex(bestIdx, true);
}
function generateSampleCandles(tf, count = 300, startPrice = 3583.61) {
  const step = TF_SECONDS[tf], alignedEnd = Math.floor(Math.floor(Date.now() / 1000) / step) * step, candles = [];
  let price = startPrice;
  for (let i = count; i > 0; i--) {
    const open = price, close = Number((open + (Math.random() - 0.5) * 3.2).toFixed(2));
    candles.push({
      time: alignedEnd - i * step, open, close,
      high: Number((Math.max(open, close) + Math.random() * 1.8).toFixed(2)),
      low: Number((Math.min(open, close) - Math.random() * 1.8).toFixed(2)),
    });
    price = close;
  }
  return candles;
}
function applyTick(price, unixSec) {
  const bucket = Math.floor(unixSec / TF_SECONDS[currentTf]) * TF_SECONDS[currentTf];
  if (!currentBar || bucket > currentBar.time) {
    currentBar = { time: bucket, open: price, high: price, low: price, close: price };
    loadedCandles.push({ ...currentBar });
  } else {
    currentBar.high = Math.max(currentBar.high, price);
    currentBar.low = Math.min(currentBar.low, price);
    currentBar.close = price;
    if (loadedCandles.length) loadedCandles[loadedCandles.length - 1] = { ...currentBar };
  }
  candleSeries.update(currentBar);
  syncJournalLivePrices();
  scheduleRenderDrawings();
  updatePipCalculator();
}
function startSimulatedLive(label = 'Live (Sim)') {
  stopFeeds();
  setStatus(label, true);
  simTimer = setInterval(() => {
    if (!currentBar) return;
    applyTick(Number((currentBar.close + (Math.random() - 0.5) * 0.7).toFixed(2)), Math.floor(Date.now() / 1000));
  }, 1000);
}
async function startLive() {
  stopFeeds();
  stopReplayTimer();
  mode = 'live';
  liveBtn.classList.add('active');
  replayBtn.classList.remove('active');
  replayControls.style.display = 'none';
  markers = [];
  candleSeries.setMarkers([]);
  setStatus('Connecting...', false);
  try {
    const candles = await fetchBinanceKlines({ interval: TF_BINANCE[currentTf], limit: 150 });
    loadedCandles = candles;
    candleSeries.setData(candles);
    currentBar = { ...candles[candles.length - 1] };
    ensureTradeSetup();
    chart.timeScale().fitContent();
    renderPivots(loadedCandles);
    scheduleRenderDrawings();
    updatePipCalculator();
    syncJournalLivePrices();
    ws = new WebSocket('ws = new WebSocket(`ws = new WebSocket(`wss://data-stream.binance.vision/ws/${SYMBOL.toLowerCase()}@kline_${timeframe}`);://data-stream.binance.vision/ws/${SYMBOL.toLowerCase()}@kline_${timeframe}`);://stream.binance.com:9443/ws/paxgusdt@trade');
    ws.onopen = () => setStatus('Live (PAXG)', true);
    ws.onmessage = (event) => {
      const t = JSON.parse(event.data), price = Number(t.p);
      if (!Number.isNaN(price)) applyTick(price, Math.floor(t.T / 1000));
    };
    ws.onerror = () => startSimulatedLive('Live (Sim)');
    ws.onclose = () => { if (mode === 'live' && !simTimer) startSimulatedLive('Live (Sim)'); };
  } catch {
    const fallback = generateSampleCandles(currentTf, 150, 3583.61);
    loadedCandles = fallback;
    candleSeries.setData(fallback);
    currentBar = { ...fallback[fallback.length - 1] };
    ensureTradeSetup();
    chart.timeScale().fitContent();
    renderPivots(loadedCandles);
    updatePipCalculator();
    syncJournalLivePrices();
    startSimulatedLive('Live (Sim)');
  }
}
async function startReplay() {
  stopFeeds();
  stopReplayTimer();
  mode = 'replay';
  replayBtn.classList.add('active');
  liveBtn.classList.remove('active');
  replayControls.style.display = 'flex';
  markers = [];
  candleSeries.setMarkers([]);
  setStatus('Loading Replay...', true);
  try { replayHistory = await fetchBinanceKlines({ interval: TF_BINANCE[currentTf], limit: 300 }); }
  catch { replayHistory = generateSampleCandles(currentTf, 300, 3583.61); }
  replayStartDt.min = toLocalDatetimeValue(replayHistory[0].time);
  replayStartDt.max = toLocalDatetimeValue(replayHistory[replayHistory.length - 1].time);
  setReplayIndex(Math.max(20, replayHistory.length - 50), true);
}
function placeMarker(side) {
  if (!currentBar) return;
  markers.push({
    time: currentBar.time,
    position: side === 'buy' ? 'belowBar' : 'aboveBar',
    color: side === 'buy' ? '#089981' : '#f23645',
    shape: side === 'buy' ? 'arrowUp' : 'arrowDown',
    text: `${side === 'buy' ? 'BUY' : 'SELL'} @ ${currentBar.close.toFixed(2)}`,
  });
  candleSeries.setMarkers(markers);
  logTradeToJournal(side);
}

// Listeners
calcToggleBtn.addEventListener('click', () => {
  const isOpen = calcPanel.style.display !== 'none';
  calcPanel.style.display = isOpen ? 'none' : 'flex';
  calcToggleBtn.classList.toggle('active', !isOpen);
  if (!isOpen) { ensureTradeSetup(); scheduleRenderDrawings(); }
  updatePipCalculator();
});
calcCloseBtn.addEventListener('click', () => { calcPanel.style.display = 'none'; calcToggleBtn.classList.remove('active'); });
calcUseCloseBtn.addEventListener('click', () => {
  if (!currentBar) return;
  const close = Number(currentBar.close.toFixed(2));
  tradeSetup.entry = close;
  calcEntry.value = close.toFixed(2);
  saveChartSettings();
  updatePipCalculator();
  scheduleRenderDrawings();
});
calcUseHlineBtn.addEventListener('click', () => {
  const d = drawings[selectedIndex];
  if (d && d.type === 'hline') {
    const sl = Number(d.price.toFixed(2));
    tradeSetup.sl = sl;
    calcSl.value = sl.toFixed(2);
    saveChartSettings();
    updatePipCalculator();
    scheduleRenderDrawings();
  }
});
calcLinesBtn.addEventListener('click', () => {
  showTradeLines = !showTradeLines;
  calcLinesBtn.classList.toggle('active', showTradeLines);
  if (showTradeLines) ensureTradeSetup();
  saveChartSettings();
  scheduleRenderDrawings();
});
[calcPair, calcBalance, calcRiskPct, calcEntry, calcSl, calcTp].forEach((el) => {
  el.addEventListener('input', () => { updatePipCalculator(); saveChartSettings(); scheduleRenderDrawings(); });
  el.addEventListener('change', () => { updatePipCalculator(); saveChartSettings(); scheduleRenderDrawings(); });
});

m15PivotsBtn.addEventListener('click', () => { show15mPivots = !show15mPivots; m15PivotsBtn.classList.toggle('active', show15mPivots); saveChartSettings(); renderPivots(getActiveCandles()); });
h4PivotsBtn.addEventListener('click', () => { show4hPivots = !show4hPivots; h4PivotsBtn.classList.toggle('active', show4hPivots); saveChartSettings(); renderPivots(getActiveCandles()); });
dailyPivotsBtn.addEventListener('click', () => { showDailyPivots = !showDailyPivots; dailyPivotsBtn.classList.toggle('active', showDailyPivots); saveChartSettings(); renderPivots(getActiveCandles()); });
weeklyPivotsBtn.addEventListener('click', () => { showWeeklyPivots = !showWeeklyPivots; weeklyPivotsBtn.classList.toggle('active', showWeeklyPivots); saveChartSettings(); renderPivots(getActiveCandles()); });

liveBtn.addEventListener('click', startLive);
replayBtn.addEventListener('click', startReplay);
buyBtn.addEventListener('click', () => placeMarker('buy'));
sellBtn.addEventListener('click', () => placeMarker('sell'));
playPauseBtn.addEventListener('click', toggleReplayPlay);
stepBtn.addEventListener('click', () => { stopReplayTimer(); stepReplayForward(); });
speedBtn.addEventListener('click', () => {
  replaySpeedIdx = (replaySpeedIdx + 1) % replaySpeeds.length;
  speedBtn.textContent = replaySpeedLabels[replaySpeedIdx];
  if (replayPlaying) { clearInterval(replayTimer); replayTimer = setInterval(stepReplayForward, replaySpeeds[replaySpeedIdx]); }
});
resetReplayBtn.addEventListener('click', () => { stopReplayTimer(); setReplayIndex(Math.max(20, replayHistory.length - 50), true); });

replayStartDt.addEventListener('focus', () => { isEditingReplayDate = true; stopReplayTimer(); });
replayStartDt.addEventListener('blur', () => { isEditingReplayDate = false; });
replayStartDt.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); isEditingReplayDate = false; jumpToDateReplayStart(); }
});
replayGoBtn.addEventListener('click', () => { isEditingReplayDate = false; jumpToDateReplayStart(); });

tfButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tfButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentTf = btn.dataset.tf;
    if (mode === 'live') startLive(); else startReplay();
  });
});

// Restore saved state & boot
drawings = loadDrawings();
loadChartSettings();
m15PivotsBtn.classList.toggle('active', show15mPivots);
h4PivotsBtn.classList.toggle('active', show4hPivots);
dailyPivotsBtn.classList.toggle('active', showDailyPivots);
weeklyPivotsBtn.classList.toggle('active', showWeeklyPivots);
calcLinesBtn.classList.toggle('active', showTradeLines);
if (tradeSetup.entry != null) calcEntry.value = Number(tradeSetup.entry).toFixed(2);
if (tradeSetup.sl != null) calcSl.value = Number(tradeSetup.sl).toFixed(2);
if (tradeSetup.tp != null) calcTp.value = Number(tradeSetup.tp).toFixed(2);

updatePipCalculator();
renderJournal();
resizeAll();
setInterval(tickJournalEverySecond, 1000);
startLive();
// pdhPdl.js

let pdhLine = null;
let pdlLine = null;

/**
 * Calculates Previous Day High & Low using UTC day boundaries.
 * Expects candles sorted oldest -> newest: [{ time, open, high, low, close }, ...]
 * where `time` is a Unix timestamp in seconds.
 */
export function calculatePDHPDL(candles) {
  if (!candles || candles.length === 0) return null;

  const getUtcDayKey = (unixSec) => {
    const d = new Date(unixSec * 1000);
    return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  };

  // Identify the current (latest) UTC day from the last candle
  const latestDayKey = getUtcDayKey(candles[candles.length - 1].time);

  // Collect all candles from the UTC day immediately BEFORE the latest day
  let prevDayKey = null;
  let high = -Infinity;
  let low = Infinity;

  for (let i = candles.length - 1; i >= 0; i--) {
    const c = candles[i];
    const dayKey = getUtcDayKey(c.time);

    if (dayKey === latestDayKey) continue; // Skip today's forming candles

    if (prevDayKey === null) {
      prevDayKey = dayKey;
    }

    if (dayKey !== prevDayKey) break; // Done collecting previous day

    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
  }

  if (prevDayKey === null) return null;
  return { pdh: high, pdl: low };
}

/**
 * Draws or updates PDH and PDL price lines on the candlestick series.
 */
export function updatePDHPDLLines(series, candles, visible = true) {
  clearPDHPDLLines(series);
  if (!visible) return;

  const levels = calculatePDHPDL(candles);
  if (!levels) return;

  pdhLine = series.createPriceLine({
    price: levels.pdh,
    color: '#ef5350',
    lineWidth: 1,
    lineStyle: 2, // Dashed
    axisLabelVisible: true,
    title: 'PDH',
  });

  pdlLine = series.createPriceLine({
    price: levels.pdl,
    color: '#26a69a',
    lineWidth: 1,
    lineStyle: 2, // Dashed
    axisLabelVisible: true,
    title: 'PDL',
  });
}

/**
 * Removes existing PDH/PDL lines from the series.
 */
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
import { updatePDHPDLLines, calculatePreviousDayOHLC } from './pdhPdl.js';
import { startCandleTimer } from './candleTimer.js';

const SYMBOL = 'PAXGUSDT';
let currentTF = '15m';
let showPivots = true;
let showPdhPdl = true;
let pivotLines = [];
let ws = null;
let candles = [];

const chartEl = document.getElementById('chart');
const timerEl = document.getElementById('candle-countdown');

const chart = LightweightCharts.createChart(chartEl, {
  layout: {
    background: { color: '#131722' },
    textColor: '#d1d4dc',
  },
  grid: {
    vertLines: { color: '#1e222d' },
    horzLines: { color: '#1e222d' },
  },
  rightPriceScale: { borderColor: '#2a2e39' },
  timeScale: { borderColor: '#2a2e39', timeVisible: true },
  crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
});

const candleSeries = chart.addCandlestickSeries({
  upColor: '#26a69a',
  downColor: '#ef5350',
  borderVisible: false,
  wickUpColor: '#26a69a',
  wickDownColor: '#ef5350',
});

// Resize chart when window changes size
window.addEventListener('resize', () => {
  chart.applyOptions({
    width: chartEl.clientWidth,
    height: chartEl.clientHeight,
  });
});

function clearPivotLines() {
  pivotLines.forEach((line) => candleSeries.removePriceLine(line));
  pivotLines = [];
}

function updateDailyPivots() {
  clearPivotLines();
  if (!showPivots) return;

  // Uses previous COMPLETED UTC day's H, L, C
  const prev = calculatePreviousDayOHLC(candles);
  if (!prev) return;

  const { high: H, low: L, close: C } = prev;
  const P = (H + L + C) / 3;
  const levels = [
    { label: 'D R3', price: H + 2 * (P - L), color: '#ef5350' },
    { label: 'D R2', price: P + (H - L), color: '#ef5350' },
    { label: 'D R1', price: 2 * P - L, color: '#ef5350' },
    { label: 'D P',  price: P, color: '#ffb74d' },
    { label: 'D S1', price: 2 * P - H, color: '#26a69a' },
    { label: 'D S2', price: P - (H - L), color: '#26a69a' },
    { label: 'D S3', price: L - 2 * (H - P), color: '#26a69a' },
  ];

  levels.forEach((lvl) => {
    const line = candleSeries.createPriceLine({
      price: lvl.price,
      color: lvl.color,
      lineWidth: 1,
      lineStyle: 0,
      axisLabelVisible: true,
      title: lvl.label,
    });
    pivotLines.push(line);
  });
}

function refreshOverlays() {
  updateDailyPivots();
  updatePDHPDLLines(candleSeries, candles, showPdhPdl);
}

async function loadCandles(timeframe) {
  currentTF = timeframe;

  // Close previous live stream if open
  if (ws) {
    ws.close();
    ws = null;
  }

  // Fetch recent historical candles from Binance
  const url = `https://api.binance.com/api/v3/klines?symbol=${SYMBOL}&interval=${timeframe}&limit=500`;
  const res = await fetch(url);
  const raw = await res.json();

  candles = raw.map((k) => ({
    time: Math.floor(k[0] / 1000),
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
  }));

  candleSeries.setData(candles);
  refreshOverlays();
  startCandleTimer(timeframe, timerEl);

  // Connect live WebSocket updates
  ws = new WebSocket(`ws = new WebSocket(`ws = new WebSocket(`wss://data-stream.binance.vision/ws/${SYMBOL.toLowerCase()}@kline_${timeframe}`);://data-stream.binance.vision/ws/${SYMBOL.toLowerCase()}@kline_${timeframe}`);://stream.binance.com:9443/ws/${SYMBOL.toLowerCase()}@kline_${timeframe}`);
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    const k = msg.k;
    const liveCandle = {
      time: Math.floor(k.t / 1000),
      open: parseFloat(k.o),
      high: parseFloat(k.h),
      low: parseFloat(k.l),
      close: parseFloat(k.c),
    };

    candleSeries.update(liveCandle);

    // Keep local array updated so daily pivots & PDH/PDL stay accurate on rollover
    const last = candles[candles.length - 1];
    if (last && last.time === liveCandle.time) {
      candles[candles.length - 1] = liveCandle;
    } else {
      candles.push(liveCandle);
      refreshOverlays();
    }
  };
}

// Timeframe buttons
document.querySelectorAll('.tf-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tf-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    loadCandles(btn.dataset.tf);
  });
});

// Overlay toggle buttons
document.getElementById('toggle-pivots').addEventListener('click', (e) => {
  showPivots = !showPivots;
  e.target.classList.toggle('active', showPivots);
  updateDailyPivots();
});

document.getElementById('toggle-pdh-pdl').addEventListener('click', (e) => {
  showPdhPdl = !showPdhPdl;
  e.target.classList.toggle('active', showPdhPdl);
  updatePDHPDLLines(candleSeries, candles, showPdhPdl);
});

// Start app
loadCandles(currentTF);
