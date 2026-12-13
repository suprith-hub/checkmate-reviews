// Checkmate Reviews: pay only when your game review arrives.
// The card is held at upload (manual capture), charged when the coach delivers,
// and released automatically if no review arrives in time.
require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const Stripe = require('stripe');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const app = express();
const BASE_URL = process.env.BASE_URL || 'http://localhost:4242';
const WINDOW_MS = Number(process.env.REVIEW_WINDOW_HOURS || 48) * 3600 * 1000;

const TIERS = {
  quick: { name: 'Quick review: key mistakes and 3 lessons', usd: 500 },
  deep: { name: 'Deep review: move-by-move annotations + voice note', usd: 1500 },
};
const RUSH_USD = 500; // extra for 12-hour delivery

// In-memory store is enough for the demo.
const reviews = new Map(); // id -> review
const log = []; // trust log shown on the coach page

function addLog(id, text) { log.unshift({ at: new Date().toISOString(), id, text }); }
function publicReview(r) { const { ...x } = r; return x; }

// Stripe webhooks need the raw body, so this route is registered before express.json().
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  handleEvent(event);
  res.json({ received: true });
});

function handleEvent(event) {
  const obj = event.data.object;
  const id = obj.metadata && obj.metadata.reviewId;
  const r = id && reviews.get(id);
  if (!r) return;
  switch (event.type) {
    case 'checkout.session.completed':
      r.paymentIntent = obj.payment_intent;
      markHeld(r);
      break;
    case 'payment_intent.amount_capturable_updated':
      r.paymentIntent = obj.id;
      markHeld(r);
      break;
    case 'payment_intent.succeeded':
      r.status = 'charged';
      addLog(r.id, `Charged $${(r.amount / 100).toFixed(2)} after the review was delivered`);
      break;
    case 'payment_intent.canceled':
      r.status = 'released';
      addLog(r.id, 'Hold released: no review in time, the player was not charged');
      break;
  }
}

function markHeld(r) {
  if (r.status !== 'awaiting_payment') return;
  r.status = 'held';
  r.heldAt = Date.now();
  r.deadline = r.heldAt + (r.rush ? 12 * 3600 * 1000 : WINDOW_MS);
  addLog(r.id, `Card held for $${(r.amount / 100).toFixed(2)}; game sent to coach queue`);
}

app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

app.get('/api/tiers', (_req, res) => res.json({ tiers: TIERS, rushUsd: RUSH_USD }));

// 1. Player uploads a game and the card is held through Checkout (manual capture).
app.post('/api/reviews', async (req, res) => {
  try {
    const { pgn, tier = 'quick', rush = false, email, playerName } = req.body;
    if (!pgn || !TIERS[tier]) return res.status(400).json({ error: 'Game (PGN) and a valid tier are required' });
    const id = crypto.randomUUID().slice(0, 8);
    const amount = TIERS[tier].usd + (rush ? RUSH_USD : 0);
    const r = { id, pgn, tier, rush: !!rush, email, playerName, amount, status: 'awaiting_payment', createdAt: Date.now() };
    reviews.set(id, r);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: email || undefined,
      line_items: [
        { quantity: 1, price_data: { currency: 'usd', unit_amount: TIERS[tier].usd, product_data: { name: TIERS[tier].name } } },
        ...(rush ? [{ quantity: 1, price_data: { currency: 'usd', unit_amount: RUSH_USD, product_data: { name: 'Rush: review within 12 hours' } } }] : []),
      ],
      payment_intent_data: {
        capture_method: 'manual', // hold now, charge only on delivery
        metadata: { reviewId: id },
        description: `Chess game review ${id}`,
      },
      metadata: { reviewId: id },
      success_url: `${BASE_URL}/status.html?id=${id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/?cancelled=1`,
    });
    r.sessionId = session.id;
    res.json({ url: session.url, id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Fallback sync in case the webhook is slow or not running during the demo.
app.get('/api/reviews/:id', async (req, res) => {
  const r = reviews.get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  try {
    if (r.status === 'awaiting_payment' && r.sessionId) {
      const s = await stripe.checkout.sessions.retrieve(r.sessionId);
      if (s.payment_intent) {
        const pi = await stripe.paymentIntents.retrieve(s.payment_intent);
        r.paymentIntent = pi.id;
        if (pi.status === 'requires_capture') markHeld(r);
      }
    }
  } catch (err) { console.error('sync failed', err.message); }
  res.json(publicReview(r));
});

app.get('/api/reviews', (_req, res) => {
  res.json({ reviews: [...reviews.values()].sort((a, b) => b.createdAt - a.createdAt), log: log.slice(0, 30) });
});

// 2. Coach delivers the review, and only then is the card charged.
app.post('/api/reviews/:id/deliver', async (req, res) => {
  const r = reviews.get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  if (r.status !== 'held') return res.status(409).json({ error: `Review is ${r.status}, not waiting for delivery` });
  if (!req.body.annotation) return res.status(400).json({ error: 'Annotation is required' });
  try {
    r.annotation = req.body.annotation;
    r.coach = req.body.coach || 'Battle Chess Skool coach';
    r.deliveredAt = Date.now();
    const pi = await stripe.paymentIntents.capture(r.paymentIntent);
    r.status = pi.status === 'succeeded' ? 'charged' : r.status;
    addLog(r.id, `Review delivered by ${r.coach}; payment captured`);
    res.json(publicReview(r));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// 3. Trust rule: no review in time means the hold is released.
async function release(r, reason) {
  try {
    await stripe.paymentIntents.cancel(r.paymentIntent, { cancellation_reason: 'abandoned' });
    r.status = 'released';
    addLog(r.id, reason);
  } catch (err) { console.error('release failed', err.message); }
}

// Demo button: pretend the deadline has passed.
app.post('/api/reviews/:id/fast-forward', async (req, res) => {
  const r = reviews.get(req.params.id);
  if (!r || r.status !== 'held') return res.status(409).json({ error: 'Only held reviews can expire' });
  r.deadline = Date.now() - 1;
  await release(r, 'Deadline passed with no review: hold released automatically, player not charged');
  res.json(publicReview(r));
});

setInterval(() => {
  for (const r of reviews.values()) {
    if (r.status === 'held' && r.deadline && Date.now() > r.deadline) {
      release(r, 'Deadline passed with no review: hold released automatically, player not charged');
    }
  }
}, 30 * 1000);

// Coach earnings for the month (charged reviews only).
app.get('/api/earnings', (_req, res) => {
  const charged = [...reviews.values()].filter(r => r.status === 'charged');
  res.json({ count: charged.length, usd: charged.reduce((s, r) => s + r.amount, 0) / 100 });
});

app.listen(4242, () => console.log(`Checkmate Reviews running at ${BASE_URL}`));
