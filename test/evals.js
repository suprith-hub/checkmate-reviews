// Evals against a running server and the Stripe sandbox.
//   1. Guardrail scenarios: bad input must be refused with a clear message.
//   2. Stripe configuration: referral code, Payment Link, Checkout.
//   3. Trust-rule invariants over EVERY review payment in the sandbox: the rules must never have been broken.
// Run: npm start (in another terminal), then: npm run evals   (EVAL_BASE_URL=https://... to check the live site)
require('dotenv').config();
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const L = require('../lib');

const BASE = (process.env.EVAL_BASE_URL || 'http://localhost:4242').replace(/\/$/, '');
const HOUR = 3600e3;
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const GAME = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#';

(async () => {
  // ---------- 1. Guardrail scenarios ----------
  const me = (await post('/api/signup', { name: 'Eval Player', email: 'eval-player@example.com', country: 'GB' })).body;
  check('Sign-up creates a Stripe Customer paying in GBP', me.customerId && me.currency === 'gbp', me.currency);

  const order = (extra) => post('/api/reviews', { customerId: me.customerId, tier: 'quick', ...extra });
  let r = await order({ game: '1. e4 e5 2. Ke3 Qh4' });
  check('Illegal move in PGN is refused', r.status === 400 && /illegal/.test(r.body.error), r.body.error);
  r = await order({ game: 'https://evil.example.com/game/1' });
  check('Links from other sites are refused (no fetching arbitrary URLs)', r.status === 400 && /Only Chess.com and Lichess/.test(r.body.error), r.body.error);
  r = await order({ game: 'https://lichess.org/@/someone' });
  check('Lichess non-game page is refused', r.status === 400, r.body.error);
  r = await order({ game: GAME, rating: '42' });
  check('Out-of-range rating is refused', r.status === 400 && /between 100 and 3300/.test(r.body.error), r.body.error);
  r = await order({ game: GAME, goal: 'x'.repeat(201) });
  check('Over-long question is refused', r.status === 400, r.body.error);
  r = await post('/api/reviews', { customerId: 'cus_doesnotexist', tier: 'quick', game: GAME });
  check('Unknown customer cannot order', r.status >= 400, r.body.error);
  r = await order({ game: GAME, tier: 'rush' });
  check('Rush cannot be bought on its own', r.status === 400, r.body.error);

  // ---------- 2. Stripe configuration ----------
  r = await order({ game: GAME, rating: '1200', goal: 'Why did I lose so fast?' });
  const sid = r.body.url && r.body.url.split('/pay/')[1].split('#')[0];
  const sess = sid && (await stripe.checkout.sessions.retrieve(sid));
  check('Valid PGN opens Checkout in the player currency', sess && sess.currency === 'gbp' && sess.amount_total === 400, sess && `${sess.currency} ${sess.amount_total}`);
  check('Checkout accepts referral codes', sess && sess.allow_promotion_codes === true);

  r = await order({ game: 'https://www.chess.com/game/live/68032361641' });
  check('Chess.com game link is accepted', r.status === 200, r.body.error);

  const promo = (await stripe.promotionCodes.list({ code: 'ARJUN50', limit: 1 })).data[0];
  check('Referral code ARJUN50 exists', !!promo);
  check('Referral code guardrail: first order only', promo && promo.restrictions.first_time_transaction === true);
  check('Referral code guardrail: capped redemptions', promo && promo.max_redemptions > 0, promo && promo.max_redemptions);

  const link = (await stripe.paymentLinks.list({ active: true, limit: 100 })).data.find((l) => l.metadata.app === 'checkmate');
  check('Coach Payment Link exists', !!link, link && link.url);
  check('Payment Link holds the card (manual capture)', link && link.payment_intent_data && link.payment_intent_data.capture_method === 'manual');
  check('Payment Link asks for the game link', link && link.custom_fields.some((f) => f.key === 'game_link'));

  // ---------- 3. Trust-rule invariants over every review payment ----------
  const pis = [];
  for await (const pi of stripe.paymentIntents.list({ limit: 100, expand: ['data.latest_charge'] })) {
    if (pi.metadata.app === 'checkmate') pis.push(pi);
    if (pis.length >= 300) break;
  }
  const charged = pis.filter((p) => p.status === 'succeeded');
  const released = pis.filter((p) => p.status === 'canceled');
  const bad = (list, f) => list.filter(f).map((p) => p.id.slice(-6));

  let v = bad(charged, (p) => !p.metadata.note_0 || !p.metadata.delivered_at);
  check(`Never charged without a delivered review (${charged.length} charged)`, v.length === 0, v.join(','));
  v = bad(pis, (p) => p.amount_received > p.amount);
  check(`Never charged more than was authorised (${pis.length} payments)`, v.length === 0, v.join(','));
  v = bad(charged, (p) => Number(p.metadata.delivered_at) > p.created * 1000 + 48 * HOUR + 60e3);
  check('Never charged after the 48-hour deadline', v.length === 0, v.join(','));
  v = bad(released, (p) => p.amount_received !== 0);
  check(`Released holds charged nothing (${released.length} released)`, v.length === 0, v.join(','));
  const late = charged.filter((p) => p.metadata.rush_missed === 'true');
  v = bad(late, (p) => {
    const base = { usd: 500, gbp: 400, eur: 500, cad: 700, aud: 800 };
    const deep = { usd: 1500, gbp: 1200, eur: 1400, cad: 2000, aud: 2300 };
    const b = (p.metadata.tier === 'deep' ? deep : base)[p.currency];
    return p.amount_received !== L.captureAmount({ amount: p.amount, late: true, base, rushFee: Number(p.metadata.rush_amount || base[p.currency]) }) && p.amount_received !== p.amount - Number(p.metadata.rush_amount);
  });
  check(`Late rush reviews were charged without the rush fee (${late.length} late)`, v.length === 0, v.join(','));
  const disputed = charged.filter((p) => p.latest_charge && p.latest_charge.disputed);
  const undefended = [];
  for (const p of disputed) {
    const d = (await stripe.disputes.list({ payment_intent: p.id, limit: 1 })).data[0];
    if (d && p.metadata.note_0 && !(d.evidence_details && d.evidence_details.submission_count > 0)) undefended.push(p.id.slice(-6));
  }
  check(`Every dispute on a delivered review was answered with evidence (${disputed.length} disputed)`, undefended.length === 0, undefended.join(','));

  // ---------- Report ----------
  const pass = results.filter((x) => x.ok).length;
  for (const x of results) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.detail && !x.ok ? `  -> ${x.detail}` : ''}`);
  console.log(`\n${pass}/${results.length} evals passed against ${BASE}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error('Eval run failed:', e.message); process.exit(1); });
