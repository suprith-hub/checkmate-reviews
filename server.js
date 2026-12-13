// Checkmate Reviews: one chess game, reviewed by a coach in Bengaluru, paid only when the review arrives.
//
// The rule the software enforces:
//   - At checkout the card is only AUTHORISED (Payment Intent with capture_method=manual).
//   - It is CAPTURED only when the coach delivers the annotated review.
//   - Rush orders promise delivery in 12h. If a rush review arrives late, only the standard price is
//     captured (PARTIAL CAPTURE) and the rush fee is released automatically.
//   - If the review is not delivered within 48h, the authorisation is CANCELLED and the coach can no
//     longer capture it, even by clicking Deliver.
//
// Stripe is the system of record: every review lives on its Payment Intent (status + metadata), so the
// app keeps no database and survives restarts on any host.
require('dotenv').config();
const express = require('express');
const Stripe = require('stripe');
const L = require('./lib');

if (!process.env.STRIPE_SECRET_KEY) {
  console.error('Missing STRIPE_SECRET_KEY. Copy .env.example to .env and add your sk_test_ key.');
  process.exit(1);
}
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const app = express();
const PORT = process.env.PORT || 4242;
const BASE_URL = (
  process.env.BASE_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`) ||
  `http://localhost:${PORT}`
).replace(/\/$/, '');
const IS_PUBLIC = !/localhost|127\.0\.0\.1/.test(BASE_URL);

const APP = 'checkmate';
const HOUR = 3600 * 1000;
const WINDOW_H = Number(process.env.REVIEW_WINDOW_HOURS || 48);
const RUSH_H = 12;
const METER_EVENT = 'chess_review_delivered';
const COACH = process.env.COACH_NAME || 'Coach Arjun, Battle Chess Skool';

// Players abroad pay in their own currency. India is deliberately not offered: this is an export service.
const COUNTRIES = [
  ['US', 'United States', 'usd'], ['GB', 'United Kingdom', 'gbp'], ['CA', 'Canada', 'cad'],
  ['AU', 'Australia', 'aud'], ['IE', 'Ireland', 'eur'], ['DE', 'Germany', 'eur'], ['FR', 'France', 'eur'],
  ['NL', 'Netherlands', 'eur'], ['ES', 'Spain', 'eur'], ['AE', 'United Arab Emirates', 'usd'], ['SG', 'Singapore', 'usd'],
];
const currencyFor = (country) => (COUNTRIES.find((c) => c[0] === country) || [])[2] || 'usd';

// One Stripe Price per item, with clean local amounts in five currencies (currency_options).
const CATALOG = {
  quick: { name: 'Quick game review', description: 'Key mistakes and 3 lessons from one game', amounts: { usd: 500, gbp: 400, eur: 500, cad: 700, aud: 800 } },
  deep: { name: 'Deep game review', description: 'Move-by-move annotations plus a voice note', amounts: { usd: 1500, gbp: 1200, eur: 1400, cad: 2000, aud: 2300 } },
  rush: { name: 'Rush delivery (12 hours)', description: 'Your review within 12 hours instead of 48', amounts: { usd: 500, gbp: 400, eur: 500, cad: 700, aud: 800 } },
};
const lookupKey = (k) => `checkmate_${k}_v1`;
const PRICES = {};

const fmt = (amount, currency) => new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100);

// Live activity feed shown on the coach page. Webhook entries prove the webhook is wired up.
const feed = [];
let lastWebhookAt = null;
function addFeed(source, text) {
  feed.unshift({ at: new Date().toISOString(), source, text });
  feed.length = Math.min(feed.length, 50);
}

// ---------- One-time setup in the Stripe account (idempotent) ----------
async function ensureCatalog() {
  const keys = Object.keys(CATALOG).map(lookupKey);
  const existing = await stripe.prices.list({ lookup_keys: keys, limit: 10 });
  for (const p of existing.data) PRICES[p.lookup_key.split('_')[1]] = p.id;
  for (const [k, item] of Object.entries(CATALOG)) {
    if (PRICES[k]) continue;
    const product = await stripe.products.create({ name: item.name, description: item.description, metadata: { app: APP } });
    const { usd, ...others } = item.amounts;
    const price = await stripe.prices.create({
      product: product.id,
      currency: 'usd',
      unit_amount: usd,
      currency_options: Object.fromEntries(Object.entries(others).map(([c, a]) => [c, { unit_amount: a }])),
      lookup_key: lookupKey(k),
    });
    PRICES[k] = price.id;
  }
  console.log('Catalog ready:', PRICES);
}

async function ensureMeter() {
  const meters = await stripe.billing.meters.list({ status: 'active', limit: 100 });
  if (meters.data.some((m) => m.event_name === METER_EVENT)) return;
  await stripe.billing.meters.create({
    display_name: 'Chess reviews delivered',
    event_name: METER_EVENT,
    default_aggregation: { formula: 'count' },
    customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
  });
  console.log('Billing meter created:', METER_EVENT);
}

let webhookSecret = process.env.STRIPE_WEBHOOK_SECRET && !process.env.STRIPE_WEBHOOK_SECRET.endsWith('xxx') ? process.env.STRIPE_WEBHOOK_SECRET : null;
async function ensureWebhook() {
  if (webhookSecret || !IS_PUBLIC) return;
  // On a public host, register our own webhook endpoint so deployment needs no manual dashboard step.
  const url = `${BASE_URL}/webhook`;
  const list = await stripe.webhookEndpoints.list({ limit: 100 });
  for (const w of list.data) if (w.url === url) await stripe.webhookEndpoints.del(w.id);
  const ep = await stripe.webhookEndpoints.create({
    url,
    description: 'Checkmate Reviews (registered automatically on boot)',
    enabled_events: [
      'customer.created', 'checkout.session.completed', 'payment_intent.amount_capturable_updated',
      'payment_intent.succeeded', 'payment_intent.canceled', 'charge.dispute.created',
    ],
  });
  webhookSecret = ep.secret;
  console.log('Webhook endpoint registered:', url);
}

// S2: a coach referral code. Guardrails: first order only, capped redemptions, one use per customer.
const PROMO_CODE = L.cleanPromoCode(process.env.REFERRAL_CODE || 'ARJUN50');
async function ensurePromo() {
  const existing = await stripe.promotionCodes.list({ code: PROMO_CODE, limit: 1 });
  if (existing.data[0]) return;
  const coupon = await stripe.coupons.create({ percent_off: 50, duration: 'once', name: 'Coach referral: 50% off your first game', metadata: { app: APP } });
  await stripe.promotionCodes.create({
    coupon: coupon.id, code: PROMO_CODE, max_redemptions: 500,
    restrictions: { first_time_transaction: true },
    metadata: { app: APP, coach: COACH },
  });
  console.log('Referral code created:', PROMO_CODE);
}

// S3: one Payment Link per coach for WhatsApp, Instagram and tournament flyers. Same hold rules as the site.
let COACH_LINK = null;
async function ensureCoachLink() {
  const links = await stripe.paymentLinks.list({ active: true, limit: 100 });
  const found = links.data.find((l) => l.metadata.app === APP && l.metadata.base_url === BASE_URL && l.metadata.version === '1');
  if (found) { COACH_LINK = found.url; return; }
  const link = await stripe.paymentLinks.create({
    line_items: [{ price: PRICES.quick, quantity: 1 }],
    custom_fields: [{ key: 'game_link', label: { type: 'custom', custom: 'Your game: Chess.com or Lichess link' }, type: 'text', text: { minimum_length: 15, maximum_length: 255 } }],
    payment_intent_data: { capture_method: 'manual', description: `Quick game review via ${COACH}'s link`, metadata: { app: APP, tier: 'quick', rush: 'false', rush_amount: '0', source: 'payment_link', coach_link: COACH } },
    customer_creation: 'always',
    allow_promotion_codes: true,
    billing_address_collection: 'required',
    after_completion: { type: 'redirect', redirect: { url: `${BASE_URL}/status.html?session_id={CHECKOUT_SESSION_ID}` } },
    metadata: { app: APP, base_url: BASE_URL, version: '1', coach: COACH },
  });
  COACH_LINK = link.url;
  console.log('Coach Payment Link created:', COACH_LINK);
}

const ready = (async () => {
  await ensureCatalog();
  await ensurePromo().catch((e) => console.error('Referral code setup skipped:', e.message));
  await ensureCoachLink().catch((e) => console.error('Payment Link setup skipped:', e.message));
  await ensureMeter().catch((e) => console.error('Meter setup skipped:', e.message));
  await ensureWebhook().catch((e) => console.error('Webhook setup failed:', e.message));
})().catch((e) => console.error('Setup failed:', e.message));

// ---------- Reviews live on Payment Intents ----------
const chunk = (prefix, text, max) => {
  const out = {};
  for (let i = 0; i < max && i * 480 < text.length; i++) out[`${prefix}${i}`] = text.slice(i * 480, (i + 1) * 480);
  return out;
};
const unchunk = (md, prefix) => {
  let s = '';
  for (let i = 0; md[`${prefix}${i}`] !== undefined; i++) s += md[`${prefix}${i}`];
  return s;
};
// Demo fast-forward is stored on the Payment Intent so every instance sees the same clock.
const nowFor = (pi) => Date.now() + Number(pi.metadata.ff_hours || 0) * HOUR;
const deadlineOf = (pi) => pi.created * 1000 + WINDOW_H * HOUR; // hard deadline: release after this
const promiseOf = (pi) => pi.created * 1000 + (pi.metadata.rush === 'true' ? RUSH_H : WINDOW_H) * HOUR;
const rushFeeOf = (pi) => (pi.metadata.rush === 'true' ? Number(pi.metadata.rush_amount || CATALOG.rush.amounts[pi.currency] || 0) : 0);
const rushLate = (pi) => pi.metadata.rush === 'true' && nowFor(pi) > promiseOf(pi);
const STATUS = { requires_capture: 'held', succeeded: 'charged', canceled: 'released' };

function analysisFor(md) {
  const pgn = unchunk(md, 'pgn_');
  if (!pgn || md.game_kind === 'chesscom') return md.game_link || '';
  try { return L.summarisePgn(pgn).analysisUrl; } catch { return md.game_link || ''; }
}

// C1: turn whatever the player pasted into a validated game. Lichess games are fetched (read-only,
// 5s timeout); Chess.com links are passed to the coach; PGN is checked move by move.
async function resolveGame(input) {
  const g = L.classifyGameInput(input);
  if (g.kind === 'chesscom') return { kind: g.kind, link: g.url, pgn: `[Site "Chess.com"]\n[Link "${g.url}"]`, summary: 'Chess.com game (coach opens the link)' };
  let pgn = g.pgn;
  if (g.kind === 'lichess') {
    const r = await fetch(`https://lichess.org/game/export/${g.id}?clocks=false&evals=false&literate=false`, { headers: { Accept: 'application/x-chess-pgn' }, signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (!r || !r.ok) throw Object.assign(new Error('Could not load that Lichess game. Check the link, or paste the PGN instead.'), { status: 400 });
    pgn = (await r.text()).trim().slice(0, L.MAX_PGN);
  }
  const s = L.summarisePgn(pgn);
  const summary = [`${s.moves} moves`, s.opening, s.result].filter(Boolean).join(' · ');
  return { kind: g.kind, link: g.kind === 'lichess' ? g.url : '', pgn, summary };
}

function toReview(pi) {
  const md = pi.metadata;
  return {
    id: pi.id,
    ref: pi.id.slice(-6).toUpperCase(),
    tier: md.tier,
    rush: md.rush === 'true',
    player: md.player,
    country: md.country,
    customer: typeof pi.customer === 'string' ? pi.customer : pi.customer && pi.customer.id,
    amount: pi.amount,
    currency: pi.currency,
    display: fmt(pi.amount, pi.currency),
    charged: pi.status === 'succeeded' ? pi.amount_received : 0,
    chargedDisplay: pi.status === 'succeeded' ? fmt(pi.amount_received, pi.currency) : null,
    rushFeeDisplay: rushFeeOf(pi) ? fmt(rushFeeOf(pi), pi.currency) : null,
    rushMissed: pi.metadata.rush_missed === 'true' || (pi.status === 'requires_capture' && rushLate(pi)),
    promisedBy: promiseOf(pi) - Number(pi.metadata.ff_hours || 0) * HOUR,
    fastForwardHours: Number(pi.metadata.ff_hours || 0),
    status: STATUS[pi.status] || 'awaiting_payment',
    createdAt: pi.created * 1000,
    deadline: deadlineOf(pi) - Number(pi.metadata.ff_hours || 0) * HOUR,
    pgn: unchunk(md, 'pgn_'),
    annotation: unchunk(md, 'note_'),
    coach: md.coach,
    deliveredAt: md.delivered_at ? Number(md.delivered_at) : null,
    releaseReason: md.release_reason,
    receiptUrl: pi.latest_charge && pi.latest_charge.receipt_url,
    disputed: !!(pi.latest_charge && pi.latest_charge.disputed),
    viewedAt: md.viewed_at ? Number(md.viewed_at) : null,
    rating: md.rating || '',
    goal: md.goal || '',
    gameLink: md.game_link || '',
    summary: md.game_summary || '',
    analysisUrl: analysisFor(md),
    source: md.source || 'site',
  };
}

async function release(pi, reason) {
  await stripe.paymentIntents.update(pi.id, { metadata: { release_reason: reason } });
  const done = await stripe.paymentIntents.cancel(pi.id, { cancellation_reason: 'abandoned', expand: ['latest_charge'] });
  addFeed('app', `${pi.id.slice(-6).toUpperCase()}: ${reason}`);
  return done;
}

// The deadline is enforced every time a review is read, and by a background sweep.
async function enforce(pi) {
  if (pi.status === 'requires_capture' && nowFor(pi) > deadlineOf(pi)) {
    return release(pi, 'Deadline passed with no review. Hold released automatically, player not charged.');
  }
  return pi;
}

async function listReviews(customer) {
  const params = { limit: 100, expand: ['data.latest_charge'] };
  if (customer) params.customer = customer;
  const res = await stripe.paymentIntents.list(params);
  const pis = res.data.filter((p) => p.metadata.app === APP && STATUS[p.status]);
  return Promise.all(pis.map(enforce)).then((all) => all.map(toReview));
}

async function getPi(id) {
  const pi = await stripe.paymentIntents.retrieve(id, { expand: ['latest_charge'] });
  if (pi.metadata.app !== APP) throw Object.assign(new Error('Not found'), { status: 404 });
  return enforce(pi);
}

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error(err.message);
    res.status(err.status || err.statusCode || 500).json({ error: err.message });
  });

// ---------- Webhook (raw body, registered before express.json) ----------
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!webhookSecret) return res.status(400).send('Webhook secret not configured');
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  const o = event.data.object;
  const ref = (id) => (id || '').slice(-6).toUpperCase();
  lastWebhookAt = Date.now();
  switch (event.type) {
    case 'customer.created':
      if (o.metadata && o.metadata.app === APP) addFeed('webhook', `customer.created: ${o.name} signed up from ${o.metadata.country}`);
      break;
    case 'charge.dispute.created':
      defendDispute(o).catch((e) => console.error('Dispute defence failed:', e.message));
      break;
    case 'checkout.session.completed':
      if (o.metadata && o.payment_link) attachPaymentLinkGame(o).catch((e) => console.error('Attach failed:', e.message));
      if (o.metadata && o.metadata.app === APP) addFeed('webhook', `checkout.session.completed: new game ${ref(o.payment_intent)} is in the queue, ${fmt(o.amount_total, o.currency)} authorised`);
      break;
    case 'payment_intent.amount_capturable_updated':
      if (o.metadata.app === APP) addFeed('webhook', `payment_intent.amount_capturable_updated: ${ref(o.id)} card held, not charged`);
      break;
    case 'payment_intent.succeeded':
      if (o.metadata.app === APP) addFeed('webhook', `payment_intent.succeeded: ${ref(o.id)} charged ${fmt(o.amount_received, o.currency)} after delivery${o.amount_received < o.amount ? ` (partial capture, ${fmt(o.amount - o.amount_received, o.currency)} released)` : ''}`);
      break;
    case 'payment_intent.canceled':
      if (o.metadata.app === APP) addFeed('webhook', `payment_intent.canceled: ${ref(o.id)} hold released, player not charged`);
      break;
  }
  res.json({ received: true });
});

app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

// ---------- API ----------
app.get('/api/config', (req, res) => {
  const currency = req.query.country ? currencyFor(req.query.country) : (req.query.currency || 'usd');
  const prices = Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, fmt(v.amounts[currency], currency)]));
  res.json({ countries: COUNTRIES, currency, prices, windowHours: WINDOW_H, rushHours: RUSH_H });
});

app.get('/api/health', (_req, res) =>
  res.json({ baseUrl: BASE_URL, webhook: !!webhookSecret, lastWebhookAt, prices: Object.keys(PRICES).length === 3 }));

// Sign up (or sign back in) with name, email and country. Creates a Stripe Customer.
app.post('/api/signup', wrap(async (req, res) => {
  const { name, email, country } = req.body;
  if (!name || !email || !country) return res.status(400).json({ error: 'Name, email and country are required' });
  const currency = currencyFor(country);
  const found = await stripe.customers.list({ email, limit: 1 });
  const data = { name, address: { country }, metadata: { app: APP, country, currency } };
  const customer = found.data[0]
    ? await stripe.customers.update(found.data[0].id, data)
    : await stripe.customers.create({ email, ...data });
  if (!found.data[0]) addFeed('app', `${name} signed up from ${country}, pays in ${currency.toUpperCase()}`);
  res.json({ customerId: customer.id, name, email, country, currency });
}));

app.get('/api/me/:customerId', wrap(async (req, res) => {
  const c = await stripe.customers.retrieve(req.params.customerId);
  if (c.deleted || !c.metadata || c.metadata.app !== APP) return res.status(404).json({ error: 'Account not found' });
  res.json({
    customer: { id: c.id, name: c.name, email: c.email, country: c.metadata.country, currency: c.metadata.currency },
    reviews: await listReviews(c.id),
  });
}));

// Player sends a game: Checkout in the player's currency, card authorised only.
app.post('/api/reviews', wrap(async (req, res) => {
  await ready;
  const { customerId, tier = 'quick', rush = false } = req.body;
  if (!customerId) return res.status(401).json({ error: 'Please sign up first' });
  if (!CATALOG[tier] || tier === 'rush') return res.status(400).json({ error: 'Choose a valid review type' });
  let game, rating, goal;
  try {
    game = await resolveGame(req.body.game || req.body.pgn);
    rating = L.cleanRating(req.body.rating);
    goal = L.cleanGoal(req.body.goal);
  } catch (e) {
    return res.status(e.status || 400).json({ error: e.message });
  }
  const c = await stripe.customers.retrieve(customerId);
  if (c.deleted || !c.metadata || c.metadata.app !== APP) return res.status(401).json({ error: 'Please sign up first' });
  const currency = c.metadata.currency || 'usd';
  const hours = WINDOW_H;
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer: c.id,
    currency,
    line_items: [{ price: PRICES[tier], quantity: 1 }, ...(rush ? [{ price: PRICES.rush, quantity: 1 }] : [])],
    payment_intent_data: {
      capture_method: 'manual',
      description: `${CATALOG[tier].name}${rush ? ' (rush)' : ''} for ${c.name}`,
      metadata: {
        app: APP, tier, rush: String(!!rush), rush_amount: rush ? String(CATALOG.rush.amounts[currency]) : '0',
        player: c.name || '', country: c.metadata.country || '', ...chunk('pgn_', game.pgn, 12),
        game_kind: game.kind, game_link: game.link, game_summary: game.summary.slice(0, 200), rating, goal,
      },
    },
    custom_text: {
      submit: {
        message: rush
          ? `Your card is only authorised now. You are charged when your review is delivered. If it misses the ${RUSH_H}-hour rush promise, the rush fee is dropped automatically. No review within ${WINDOW_H} hours means you pay nothing.`
          : `Your card is only authorised now. You are charged when your review is delivered. If it is not delivered within ${hours} hours, the hold is released and you pay nothing.`,
      },
    },
    allow_promotion_codes: true,
    metadata: { app: APP, tier },
    success_url: `${BASE_URL}/status.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${BASE_URL}/play.html?cancelled=1`,
  });
  res.json({ url: session.url });
}));

// After Checkout: find the Payment Intent behind the session.
app.get('/api/session/:sessionId', wrap(async (req, res) => {
  const s = await stripe.checkout.sessions.retrieve(req.params.sessionId);
  if (!s.payment_intent) return res.json({ pending: true });
  if (s.payment_link) await attachPaymentLinkGame(s);
  res.json({ id: s.payment_intent });
}));

// S3: a Payment Link order carries the game link in a custom field; copy it onto the Payment Intent once.
async function attachPaymentLinkGame(s) {
  const pi = await stripe.paymentIntents.retrieve(s.payment_intent);
  if (pi.metadata.app !== APP || pi.metadata.pgn_0) return;
  const raw = ((s.custom_fields || []).find((f) => f.key === 'game_link') || {}).text;
  let game;
  try { game = await resolveGame(raw && raw.value); } catch (e) { game = { kind: 'unchecked', link: '', pgn: String((raw && raw.value) || '').slice(0, 480), summary: `Needs a check: ${e.message}`.slice(0, 200) }; }
  const d = s.customer_details || {};
  await stripe.paymentIntents.update(pi.id, {
    metadata: {
      ...chunk('pgn_', game.pgn, 12), game_kind: game.kind, game_link: game.link, game_summary: game.summary.slice(0, 200),
      player: d.name || '', country: (d.address && d.address.country) || '',
    },
  });
  addFeed('app', `${pi.id.slice(-6).toUpperCase()}: game received through ${COACH}'s Payment Link`);
}

app.get('/api/reviews/:id', wrap(async (req, res) => {
  let pi = await getPi(req.params.id);
  // Record when the player first opens a delivered review: this is dispute evidence (S1).
  if (req.query.as === 'player' && pi.status === 'succeeded' && !pi.metadata.viewed_at) {
    pi = await stripe.paymentIntents.update(pi.id, { metadata: { viewed_at: String(Date.now()) }, expand: ['latest_charge'] });
  }
  res.json(toReview(pi));
}));

app.get('/api/coach-link', wrap(async (_req, res) => { await ready; res.json({ url: COACH_LINK, code: PROMO_CODE }); }));

// Coach queue: every review, the live feed and this month's earnings.
app.get('/api/queue', wrap(async (_req, res) => {
  const reviews = await listReviews();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const earned = {};
  for (const r of reviews) if (r.status === 'charged' && (r.deliveredAt || r.createdAt) >= monthStart) earned[r.currency] = (earned[r.currency] || 0) + r.charged;
  res.json({
    reviews,
    feed,
    earnings: { count: reviews.filter((r) => r.status === 'charged').length, byCurrency: Object.entries(earned).map(([c, a]) => fmt(a, c)) },
    webhook: { configured: !!webhookSecret, lastAt: lastWebhookAt },
  });
}));

// Coach delivers: notes are saved on the Payment Intent, then (and only then) the card is captured.
app.post('/api/reviews/:id/deliver', wrap(async (req, res) => {
  const annotation = (req.body.annotation || '').trim();
  if (!annotation) return res.status(400).json({ error: 'Write the review before delivering' });
  const pi = await getPi(req.params.id);
  if (pi.status !== 'requires_capture') {
    return res.status(409).json({ error: pi.status === 'canceled' ? 'Too late: the deadline passed and the hold was released. This review can no longer be charged.' : 'This review was already delivered.' });
  }
  const late = rushLate(pi);
  const amountToCapture = L.captureAmount({ amount: pi.amount, late, base: CATALOG[pi.metadata.tier].amounts[pi.currency] || pi.amount, rushFee: rushFeeOf(pi) });
  await stripe.paymentIntents.update(pi.id, {
    metadata: {
      coach: req.body.coach || COACH, delivered_at: String(nowFor(pi)), rush_missed: String(late),
      ...chunk('note_', annotation, 20),
    },
  });
  // Partial capture: a late rush review is charged at the standard price; Stripe releases the rest of the hold.
  const captured = await stripe.paymentIntents.capture(pi.id, { amount_to_capture: amountToCapture, expand: ['latest_charge'] });
  const ref = toReview(captured).ref;
  addFeed('app', late
    ? `${ref}: rush promise missed, so only ${fmt(captured.amount_received, captured.currency)} captured (partial capture); ${fmt(pi.amount - captured.amount_received, pi.currency)} released`
    : `${ref}: review delivered by ${req.body.coach || COACH}, ${fmt(captured.amount_received, captured.currency)} captured`);
  // Usage is recorded per player on a Billing meter (basis for the monthly club plan).
  if (captured.customer) {
    stripe.billing.meterEvents
      .create({ event_name: METER_EVENT, payload: { stripe_customer_id: String(captured.customer), value: '1' } })
      .then(() => addFeed('app', `Billing meter: 1 ${METER_EVENT} recorded for ${captured.metadata.player}`))
      .catch((e) => console.error('Meter event failed:', e.message));
  }
  res.json(toReview(captured));
}));

// Demo control: move a held review's clock forward (e.g. 13h makes a rush review late).
app.post('/api/reviews/:id/fast-forward', wrap(async (req, res) => {
  const hours = Math.max(1, Math.min(47, Number(req.body.hours || 13)));
  const pi = await getPi(req.params.id);
  if (pi.status !== 'requires_capture') return res.status(409).json({ error: 'Only held reviews can be fast-forwarded' });
  const ff = Number(pi.metadata.ff_hours || 0) + hours;
  const updated = await stripe.paymentIntents.update(pi.id, { metadata: { ff_hours: String(ff) }, expand: ['latest_charge'] });
  addFeed('app', `${toReview(updated).ref}: demo clock moved forward ${hours}h${rushLate(updated) ? ', rush promise is now missed' : ''}`);
  res.json(toReview(updated));
}));

// Demo control: act as if the deadline has already passed.
app.post('/api/reviews/:id/expire', wrap(async (req, res) => {
  const pi = await getPi(req.params.id);
  if (pi.status !== 'requires_capture') return res.status(409).json({ error: 'Only held reviews can expire' });
  res.json(toReview(await release(pi, 'Demo: deadline fast-forwarded with no review. Hold released automatically, player not charged.')));
}));

// Background sweep so holds are released even if nobody opens the app.
// S1: when a player disputes a charge, send the delivered review to their bank as evidence.
// Guardrails: only our own payments, only once, and never for a review that was not delivered.
async function defendDispute(dispute) {
  if (!['needs_response', 'warning_needs_response'].includes(dispute.status)) return;
  if (dispute.evidence_details && dispute.evidence_details.submission_count > 0) return;
  const piId = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : dispute.payment_intent && dispute.payment_intent.id;
  if (!piId) return;
  const pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge', 'customer'] });
  if (pi.metadata.app !== APP) return;
  const review = toReview(pi);
  const evidence = L.buildDisputeEvidence({ review, customer: pi.customer, productName: CATALOG[pi.metadata.tier].name });
  if (!evidence) {
    addFeed('app', `${review.ref}: dispute opened, but no delivered review to submit. Needs a human.`);
    return;
  }
  await stripe.disputes.update(dispute.id, { evidence, submit: true, metadata: { app: APP, auto_defended: 'true' } });
  addFeed('app', `${review.ref}: dispute opened (${dispute.reason}). The delivered review was sent to the bank as evidence automatically.`);
}
async function sweepDisputes() {
  const list = await stripe.disputes.list({ limit: 20 });
  for (const d of list.data) await defendDispute(d).catch((e) => console.error('Dispute defence failed:', e.message));
}

setInterval(() => {
  listReviews().catch((e) => console.error('Sweep failed:', e.message));
  sweepDisputes().catch((e) => console.error('Dispute sweep failed:', e.message));
}, 60 * 1000);

app.listen(PORT, () => console.log(`Checkmate Reviews running at ${BASE_URL} (port ${PORT})`));
