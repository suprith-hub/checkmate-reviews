// Pure logic and guardrails, kept free of Express and network calls so they can be unit-tested.
const { Chess } = require('chess.js');

const MAX_PGN = 5500;
const MAX_GOAL = 200;

// ---------- C1: game input (Chess.com link, Lichess link or PGN) ----------
// Returns { kind: 'lichess', id, url } | { kind: 'chesscom', url } | { kind: 'pgn', pgn }
// Throws a user-facing Error when the input is not allowed.
function classifyGameInput(raw) {
  const text = String(raw || '').trim();
  if (!text) throw new Error('Paste a Chess.com or Lichess game link, or the PGN.');
  if (text.length > MAX_PGN) throw new Error('That game is too long. Please send one game at a time.');

  if (/^https?:\/\//i.test(text) || /^(www\.)?(lichess\.org|chess\.com)\//i.test(text)) {
    let url;
    try { url = new URL(/^https?:/i.test(text) ? text : `https://${text}`); } catch { throw new Error('That link does not look right.'); }
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'lichess.org') {
      const m = url.pathname.match(/^\/([A-Za-z0-9]{8})([A-Za-z0-9]{4})?(\/(white|black))?\/?$/);
      if (!m) throw new Error('That Lichess link is not a game link.');
      return { kind: 'lichess', id: m[1], url: `https://lichess.org/${m[1]}` };
    }
    if (host === 'chess.com') {
      const m = url.pathname.match(/^\/(game\/)?(live|daily)\/(game\/)?(\d{5,})\/?$/) || url.pathname.match(/^\/game\/(\d{5,})\/?$/);
      if (!m) throw new Error('That Chess.com link is not a game link. Open the game, then Share and copy the link.');
      return { kind: 'chesscom', url: `https://www.chess.com${url.pathname.replace(/\/$/, '')}` };
    }
    // Guardrail: only fetch or forward links from the two sites we support.
    throw new Error('Only Chess.com and Lichess game links are supported.');
  }
  return { kind: 'pgn', pgn: text };
}

// Validates a PGN with a real chess move generator and returns a summary.
function summarisePgn(pgn) {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (e) {
    throw new Error(`That PGN has an illegal or unreadable move (${e.message.replace(/^Invalid move in PGN: /, '')}).`);
  }
  const moves = chess.history();
  if (moves.length < 2) throw new Error('That game has no moves yet.');
  const h = chess.header();
  const clean = (v) => (v && v !== '?' ? String(v) : '');
  return {
    moves: Math.ceil(moves.length / 2),
    white: clean(h.White),
    black: clean(h.Black),
    result: clean(h.Result) === '*' ? '' : clean(h.Result),
    opening: clean(h.Opening) || clean(h.ECO),
    analysisUrl: lichessAnalysisUrl(moves),
  };
}

// C4: an analysis-board link for the coach. Nothing is uploaded; the moves travel in the URL only.
function lichessAnalysisUrl(sanMoves) {
  return `https://lichess.org/analysis/pgn/${encodeURIComponent(sanMoves.slice(0, 200).join(' '))}`;
}

// ---------- C5: rating and goal ----------
function cleanRating(v) {
  if (v === undefined || v === null || v === '') return '';
  const n = Number(v);
  if (!Number.isInteger(n) || n < 100 || n > 3300) throw new Error('Rating should be a whole number between 100 and 3300.');
  return String(n);
}
function cleanGoal(v) {
  const s = String(v || '').replace(/\s+/g, ' ').trim();
  if (s.length > MAX_GOAL) throw new Error(`Keep the question to ${MAX_GOAL} characters.`);
  return s;
}

// ---------- Partial capture amount (late rush), discount-aware ----------
// The rush fee is dropped in proportion, so a 50% referral discount stays 50% after the drop.
function captureAmount({ amount, late, base, rushFee }) {
  if (!late || !rushFee) return amount;
  const share = Math.round((amount * base) / (base + rushFee));
  return Math.max(1, Math.min(amount, share));
}

// ---------- S1: dispute evidence ----------
// Returns null when there is nothing honest to submit (no delivered review): a human must look instead.
function buildDisputeEvidence({ review, customer, productName }) {
  if (!review || !review.annotation || !review.deliveredAt) return null;
  const iso = (t) => new Date(t).toISOString();
  const lines = [
    `Service: ${productName}, a written review of one chess game by ${review.coach}.`,
    `The customer sent the game and authorised the payment on ${iso(review.createdAt)}.`,
    `The card was charged only after the review was delivered, on ${iso(review.deliveredAt)}.`,
    review.viewedAt ? `The customer opened the delivered review on ${iso(review.viewedAt)}.` : 'Delivery time is recorded above.',
    '',
    'Delivered review (verbatim):',
    review.annotation,
  ];
  return {
    product_description: `${productName}: written chess game review delivered online`,
    customer_name: (customer && customer.name) || review.player || undefined,
    customer_email_address: (customer && customer.email) || undefined,
    service_date: new Date(review.deliveredAt).toISOString().slice(0, 10),
    access_activity_log: review.viewedAt
      ? `Review delivered ${iso(review.deliveredAt)}; first opened by the customer ${iso(review.viewedAt)} on the review page.`
      : `Review delivered ${iso(review.deliveredAt)} to the customer's review page.`,
    uncategorized_text: lines.join('\n').slice(0, 19000),
  };
}

// ---------- S2: referral code format ----------
function cleanPromoCode(v) {
  const s = String(v || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,20}$/.test(s)) throw new Error('Referral codes are 4 to 20 letters or digits.');
  return s;
}

module.exports = { classifyGameInput, summarisePgn, lichessAnalysisUrl, cleanRating, cleanGoal, captureAmount, buildDisputeEvidence, cleanPromoCode, MAX_PGN };
