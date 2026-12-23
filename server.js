import 'dotenv/config';
import express from 'express';
import path from 'node:path';

const app = express();
const port = Number(process.env.PORT || 3000);
const feedUrl = process.env.FEED_URL;
const apiKey = process.env.FEED_API_KEY;

let latestTick = null;

// Serve index.html, app.js, and local OHLC files from the same origin (no CORS)
app.use(express.static(path.resolve('.')));

async function fetchUpstreamQuote() {
  if (!feedUrl) return latestTick;

  const res = await fetch(feedUrl, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
  });
  if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);

  const raw = await res.json();
  latestTick = {
    symbol: 'XAUUSD',
    price: Number(raw.price ?? raw.mid ?? raw.last),
    ts: Math.floor((raw.timestamp ? Number(raw.timestamp) : Date.now()) / 1000),
  };
  return latestTick;
}

// Polling endpoint for your browser
app.get('/api/xauusd', async (_req, res) => {
  try {
    const tick = await fetchUpstreamQuote();
    if (!tick || Number.isNaN(tick.price)) {
      return res.status(502).json({ error: 'Invalid upstream tick' });
    }
    res.json(tick);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// Optional SSE stream so the browser gets push updates without manual polling
app.get('/api/xauusd/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const timer = setInterval(async () => {
    try {
      const tick = await fetchUpstreamQuote();
      if (tick && !Number.isNaN(tick.price)) {
        res.write(`data: ${JSON.stringify(tick)}\n\n`);
      }
    } catch {
      res.write(`event: status\ndata: {"status":"Disconnected"}\n\n`);
    }
  }, 5000);

  req.on('close', () => clearInterval(timer));
});

app.listen(port, () => {
  console.log(`Backtester running at http://localhost:${port}`);
});