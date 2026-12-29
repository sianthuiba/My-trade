let timerInterval = null;

const TIMEFRAME_SECONDS = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

function formatRemaining(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function startCandleTimer(timeframe, element) {
  stopCandleTimer();
  const tfSeconds = TIMEFRAME_SECONDS[timeframe];
  if (!tfSeconds || !element) return;

  const update = () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const remaining = tfSeconds - (nowSec % tfSeconds);
    element.textContent = formatRemaining(remaining);
  };

  update();
  timerInterval = setInterval(update, 1000);
}

export function stopCandleTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}
