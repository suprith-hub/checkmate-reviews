// Unit tests for the pure logic and guardrails. No network, no Stripe. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib');

const GAME = '[White "Alex"]\n[Black "Sam"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1';

test('C1: Lichess game links are recognised, with or without colour or 12-char ids', () => {
  assert.deepEqual(L.classifyGameInput('https://lichess.org/AbCd1234'), { kind: 'lichess', id: 'AbCd1234', url: 'https://lichess.org/AbCd1234' });
  assert.equal(L.classifyGameInput('https://lichess.org/AbCd1234/black').id, 'AbCd1234');
  assert.equal(L.classifyGameInput('lichess.org/AbCd1234WxYz').id, 'AbCd1234');
});

test('C1: Chess.com live and daily game links are recognised', () => {
  assert.equal(L.classifyGameInput('https://www.chess.com/game/live/68032361641').kind, 'chesscom');
  assert.equal(L.classifyGameInput('https://www.chess.com/game/daily/123456789?username=x').url, 'https://www.chess.com/game/daily/123456789');
  assert.equal(L.classifyGameInput('https://www.chess.com/live/game/68032361641').kind, 'chesscom');
});

test('C1 guardrail: other sites, non-game pages and oversize input are refused', () => {
  assert.throws(() => L.classifyGameInput('https://evil.example.com/game/1'), /Only Chess.com and Lichess/);
  assert.throws(() => L.classifyGameInput('https://lichess.org/@/someone'), /not a game link/);
  assert.throws(() => L.classifyGameInput('https://www.chess.com/member/someone'), /not a game link/);
  assert.throws(() => L.classifyGameInput('x'.repeat(L.MAX_PGN + 1)), /too long/);
  assert.throws(() => L.classifyGameInput('   '), /Paste/);
});

test('C1 guardrail: PGN is checked move by move with a chess engine', () => {
  const s = L.summarisePgn(GAME);
  assert.equal(s.moves, 7);
  assert.equal(s.white, 'Alex');
  assert.equal(s.result, '0-1');
  assert.throws(() => L.summarisePgn('1. e4 e5 2. Ke3 Qh4'), /illegal or unreadable move \(Ke3\)/);
  assert.throws(() => L.summarisePgn('hello coach please review'), /illegal or unreadable|no moves/);
});

test('C4: analysis link carries the moves in the URL only', () => {
  const s = L.summarisePgn(GAME);
  assert.ok(s.analysisUrl.startsWith('https://lichess.org/analysis/pgn/'));
  assert.ok(decodeURIComponent(s.analysisUrl).includes('e4 e5 Nf3 Nc6'));
});

test('C5 guardrail: rating range and goal length', () => {
  assert.equal(L.cleanRating(''), '');
  assert.equal(L.cleanRating('1450'), '1450');
  assert.throws(() => L.cleanRating('99'), /between 100 and 3300/);
  assert.throws(() => L.cleanRating('1450.5'), /whole number/);
  assert.equal(L.cleanGoal('  I keep   losing in time trouble '), 'I keep losing in time trouble');
  assert.throws(() => L.cleanGoal('x'.repeat(201)), /200 characters/);
});

test('Partial capture: on time charges everything; late rush drops the rush fee', () => {
  assert.equal(L.captureAmount({ amount: 1600, late: false, base: 1200, rushFee: 400 }), 1600);
  assert.equal(L.captureAmount({ amount: 1600, late: true, base: 1200, rushFee: 400 }), 1200);
  assert.equal(L.captureAmount({ amount: 800, late: true, base: 400, rushFee: 400 }), 400);
});

test('Partial capture guardrail: discounts stay proportional and never exceed the hold', () => {
  // 50% referral code on a £16 deep+rush order: £8 authorised. Late: £6 (50% of £12), not £4.
  assert.equal(L.captureAmount({ amount: 800, late: true, base: 1200, rushFee: 400 }), 600);
  for (const amount of [1, 50, 799, 1600]) {
    const c = L.captureAmount({ amount, late: true, base: 1200, rushFee: 400 });
    assert.ok(c >= 1 && c <= amount, `capture ${c} out of range for ${amount}`);
  }
});

test('S1: dispute evidence is built from the delivered review', () => {
  const ev = L.buildDisputeEvidence({
    review: { annotation: 'Defend f7.', deliveredAt: Date.UTC(2026, 11, 13, 8), createdAt: Date.UTC(2026, 11, 13, 7), viewedAt: Date.UTC(2026, 11, 13, 9), coach: 'Coach Arjun', player: 'Alex' },
    customer: { name: 'Alex Morgan', email: 'alex@example.com' },
    productName: 'Deep game review',
  });
  assert.equal(ev.service_date, '2026-12-13');
  assert.match(ev.uncategorized_text, /Defend f7\./);
  assert.match(ev.access_activity_log, /first opened by the customer/);
  assert.equal(ev.customer_email_address, 'alex@example.com');
});

test('S1 guardrail: no evidence is submitted for a review that was never delivered', () => {
  assert.equal(L.buildDisputeEvidence({ review: { annotation: '', deliveredAt: null }, productName: 'x' }), null);
  assert.equal(L.buildDisputeEvidence({ review: null, productName: 'x' }), null);
});

test('S2 guardrail: referral code format', () => {
  assert.equal(L.cleanPromoCode(' arjun50 '), 'ARJUN50');
  assert.throws(() => L.cleanPromoCode('A1'), /4 to 20/);
  assert.throws(() => L.cleanPromoCode('ARJUN-50'), /4 to 20/);
});
