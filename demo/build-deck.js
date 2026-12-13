const pptxgen = require('pptxgenjs');
const SKILL = '/Users/suprithkg/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin/e6b19c75-457e-4d4c-9f46-6da7bbf7d0e0/b31a5d80-11e5-4932-9fb1-4aa6d6c61c6d/skills/pptx';
const { applyTheme } = require(SKILL + '/scripts/apply_theme.js');
const IMG = '/Users/suprithkg/hackathon/post-images/';
const OUT = '/Users/suprithkg/hackathon/checkmate-reviews-demo-deck.pptx';

const THEME = {
  name: 'Checkmate Reviews',
  headFontFace: 'Cambria',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '14142B', lt1: 'FFFFFF', dk2: '3A3A5C', lt2: 'F1F0FA',
    accent1: '635BFF', accent2: '1F7A4D', accent3: 'B7791F', accent4: 'B23B3B', accent5: '0E7490', accent6: '8A88A8',
    hlink: '635BFF', folHlink: '4B45C4',
  },
};
const DARK = '14142B';

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5
  pres.title = 'Checkmate Reviews: demo';
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  pres.defineSlideMaster({
    title: 'Dark title',
    background: { color: DARK },
    objects: [],
    placeholders: [],
  });
  pres.defineSlideMaster({
    title: 'Title only',
    background: { color: 'FFFFFF' },
    objects: [{ text: { text: 'Checkmate Reviews · Make it Count, Bengaluru', options: { x: 0.6, y: 7.0, w: 8, h: 0.3, fontSize: 10, color: C.text2, margin: 0 } } }],
    slideNumber: { x: 12.3, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: '3A3A5C' },
  });
  pres.defineSlideMaster({
    title: 'Dark title only',
    background: { color: DARK },
    objects: [],
    slideNumber: { x: 12.3, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: 'B8B6D6' },
  });

  const title = (s, text, dark) => s.addText(text, { x: 0.6, y: 0.45, w: 12.1, h: 0.9, fontFace: 'Cambria', fontSize: 36, bold: true, color: dark ? C.background1 : C.text1, margin: 0, isTextBox: true, objectName: 'Title' });
  const pill = (s, x, y, w, text, color, name) => s.addText(text, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.25, x, y, w, h: 0.55, fill: { color }, color: C.background1, fontSize: 16, bold: true, align: 'center', valign: 'middle', objectName: name });
  const card = (s, x, y, w, h, name) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: name });

  // 1 · Title
  pres.addSection({ title: 'Hook' });
  let s = pres.addSlide({ masterName: 'Dark title', sectionTitle: 'Hook' });
  s.addText('♟', { x: 0.8, y: 1.0, w: 1.2, h: 1.1, fontSize: 60, color: C.accent1, margin: 0, isTextBox: true, objectName: 'Chess piece' });
  s.addText('Checkmate Reviews', { x: 0.8, y: 2.15, w: 11.5, h: 1.2, fontFace: 'Cambria', fontSize: 54, bold: true, color: C.background1, margin: 0, isTextBox: true, objectName: 'Title' });
  s.addText('One chess game. A coach in Bengaluru. Pay only when the review arrives.', { x: 0.8, y: 3.4, w: 11.5, h: 0.7, fontSize: 24, color: 'D6D4F0', margin: 0, isTextBox: true, objectName: 'Subtitle' });
  pill(s, 0.8, 4.6, 2.6, '9 Stripe APIs', C.accent1, 'Badge APIs');
  pill(s, 3.6, 4.6, 3.0, '23/23 evals passing', C.accent2, 'Badge evals');
  pill(s, 6.8, 4.6, 5.0, 'London player ⇄ Bengaluru coach', C.accent5, 'Badge cross-border');
  s.addText('Built for Battle Chess Skool, an academy with students in 20 countries', { x: 0.8, y: 6.4, w: 11.5, h: 0.4, fontSize: 14, color: 'B8B6D6', margin: 0, isTextBox: true, objectName: 'Customer line' });
  s.addNotes("Chess.com's engine tells you the blunder. A human coach tells you the habit behind it. Checkmate Reviews lets a club player abroad send one game to a coach in Bengaluru and pay only when the review arrives.");

  // 2 · Problem
  pres.addSection({ title: 'Problem' });
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Problem' });
  title(s, 'A club player abroad wants one game reviewed');
  const probs = [
    ['Engines show the blunder', 'Chess.com Game Review says what the best move was, not why you keep making the same mistake.'],
    ['Coaching is sold by the month', 'Players want one strong opinion on one game, not a monthly course.'],
    ['Paying a stranger abroad is risky', 'A parent in London paying a coach 8,000 km away up front has no guarantee anything arrives.'],
  ];
  probs.forEach(([h, b], i) => {
    const y = 1.7 + i * 1.65;
    s.addShape(pres.shapes.OVAL, { x: 0.6, y: y + 0.1, w: 0.7, h: 0.7, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: `Problem ${i + 1} dot` });
    s.addText(String(i + 1), { x: 0.6, y: y + 0.1, w: 0.7, h: 0.7, fontSize: 22, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: `Problem ${i + 1} number` });
    s.addText(h, { x: 1.55, y, w: 5.9, h: 0.5, fontSize: 22, bold: true, color: C.text1, margin: 0, isTextBox: true, objectName: `Problem ${i + 1} head` });
    s.addText(b, { x: 1.55, y: y + 0.5, w: 5.9, h: 0.8, fontSize: 15, color: C.text2, margin: 0, valign: 'top', isTextBox: true, objectName: `Problem ${i + 1} body` });
  });
  card(s, 8.0, 1.6, 4.7, 4.9, 'Stats card');
  [['£4', 'for one game reviewed'], ['20', 'countries the academy already teaches'], ['£0', 'charged if no review arrives']].forEach(([n, l], i) => {
    const y = 1.85 + i * 1.55;
    s.addText(n, { x: 8.4, y, w: 4.0, h: 0.85, fontFace: 'Cambria', fontSize: 48, bold: true, color: C.accent1, margin: 0, isTextBox: true, objectName: `Stat ${i + 1}` });
    s.addText(l, { x: 8.4, y: y + 0.85, w: 4.0, h: 0.45, fontSize: 15, color: C.text2, margin: 0, isTextBox: true, objectName: `Stat ${i + 1} label` });
  });
  s.addNotes('Engines tell you what went wrong, not the habit behind it. Coaching is sold monthly. And paying a stranger abroad up front is a trust problem. We fix all three for a few pounds a game.');

  // 3 · Trust rule
  pres.addSection({ title: 'Product' });
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Product' });
  title(s, 'The rule the software enforces');
  const steps = [
    ['Send a game', 'Card HELD, not charged', 'Manual capture', C.accent1],
    ['Coach delivers', 'CHARGED + Stripe receipt', 'Capture', C.accent2],
    ['Rush is late', '£12, not £16', 'Partial capture', C.accent3],
    ['No review in 48h', 'RELEASED; late charge refused', 'Cancel', C.accent4],
  ];
  steps.forEach(([h, outcome, api, col], i) => {
    const x = 0.6 + i * 3.15;
    card(s, x, 1.9, 2.75, 3.6, `Step ${i + 1} card`);
    s.addText(h, { x: x + 0.25, y: 2.15, w: 2.3, h: 0.5, fontSize: 18, bold: true, color: C.text2, margin: 0, isTextBox: true, objectName: `Step ${i + 1} trigger` });
    s.addText(outcome, { x: x + 0.25, y: 2.75, w: 2.3, h: 1.4, fontFace: 'Cambria', fontSize: 24, bold: true, color: col, margin: 0, valign: 'top', isTextBox: true, objectName: `Step ${i + 1} outcome` });
    s.addText(api, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.2, x: x + 0.25, y: 4.6, w: 2.25, h: 0.5, fill: { color: col }, color: C.background1, fontSize: 14, bold: true, align: 'center', valign: 'middle', objectName: `Step ${i + 1} API` });
    if (i < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.8, y: 3.4, w: 0.3, h: 0.4, fill: { color: C.accent6 }, line: { color: C.accent6 }, objectName: `Arrow ${i + 1}` });
  });
  s.addText('The academy sells its own coaching and is the merchant of record. Nothing is held for, or paid out to, third parties.', { x: 0.6, y: 5.9, w: 12.1, h: 0.6, fontSize: 15, italic: true, color: C.text2, margin: 0, isTextBox: true, objectName: 'Merchant note' });
  s.addNotes('Four moments, four Stripe calls. Held at checkout, captured on delivery, partially captured if the rush is late, cancelled if nothing arrives. After 48 hours the server refuses any capture, even if the coach clicks Deliver.');

  // 4 · Wow
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Product' });
  title(s, 'Three wow moments');
  const wows = [
    ['Trust across borders', 'The card is only authorised until the review arrives.'],
    ['Late rush, automatic discount', 'Partial capture charges £12 instead of £16. Nobody has to ask.'],
    ['Coaches are protected too', 'A disputed charge is answered automatically with the delivered review (Disputes API).'],
  ];
  wows.forEach(([h, b], i) => {
    const y = 1.75 + i * 1.6;
    s.addText(`WOW #${i + 1}`, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.2, x: 0.6, y, w: 1.35, h: 0.45, fill: { color: C.accent1 }, color: C.background1, fontSize: 14, bold: true, align: 'center', valign: 'middle', objectName: `Wow ${i + 1} tag` });
    s.addText(h, { x: 2.15, y: y - 0.03, w: 3.8, h: 0.5, fontSize: 20, bold: true, color: C.text1, margin: 0, isTextBox: true, objectName: `Wow ${i + 1} head` });
    s.addText(b, { x: 2.15, y: y + 0.5, w: 3.8, h: 0.8, fontSize: 15, color: C.text2, margin: 0, valign: 'top', isTextBox: true, objectName: `Wow ${i + 1} body` });
  });
  s.addImage({ path: IMG + '3-partial-capture.png', x: 6.3, y: 1.6, w: 6.4, h: 3.6, objectName: 'Partial capture screenshot', altText: "Player's review page: charged £12 instead of £16, rush fee released automatically" });
  s.addText('Live product: the player sees the rush fee released automatically', { x: 6.3, y: 5.3, w: 6.4, h: 0.4, fontSize: 12, color: C.text2, margin: 0, isTextBox: true, objectName: 'Screenshot caption' });
  s.addNotes('Wow one: held, not charged. Wow two: the coach was late on a rush, so the app captured only the standard price. Wow three: if a player disputes a delivered review, the evidence goes to the bank automatically.');

  // 5 · Cross-border
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Product' });
  title(s, 'Built cross-border from day one');
  s.addImage({ path: IMG + '2-local-currency.png', x: 0.6, y: 1.6, w: 6.4, h: 3.6, objectName: 'Local currency screenshot', altText: 'Landing page showing prices in euros for a player in Germany' });
  const head = { bold: true, color: C.background1, fill: { color: C.accent1 }, fontSize: 15 };
  const rows = [
    [{ text: 'Player in', options: head }, { text: 'Quick', options: head }, { text: 'Deep', options: head }],
    ['United Kingdom', '£4', '£12'], ['United States', '$5', '$15'], ['Germany / Ireland', '€5', '€14'], ['Canada', 'CA$7', 'CA$20'], ['Australia', 'A$8', 'A$23'],
  ];
  s.addTable(rows, { x: 7.4, y: 1.6, w: 5.3, colW: [2.5, 1.4, 1.4], rowH: 0.45, fontSize: 15, color: C.text1, border: { type: 'solid', pt: 0.5, color: 'D9D7EC' }, fill: { color: C.background1 }, objectName: 'Price table' });
  s.addText([
    { text: 'Stripe Prices with currency_options: clean local prices, never £3.94', options: { bullet: true, breakLine: true } },
    { text: 'Checkout handles international cards and 3D Secure', options: { bullet: true, breakLine: true } },
    { text: 'India is deliberately not offered: this is an export service', options: { bullet: true } },
  ], { x: 7.4, y: 4.6, w: 5.3, h: 1.7, fontSize: 15, color: C.text2, paraSpaceAfter: 6, margin: 0, valign: 'top', isTextBox: true, objectName: 'Cross-border points' });
  s.addNotes('A player in London, New York or Berlin sees a clean local price and pays in their own currency through Stripe Checkout. The money only moves when the work crosses back.');

  // 6 · Stripe APIs
  pres.addSection({ title: 'Stripe' });
  s = pres.addSlide({ masterName: 'Title only', sectionTitle: 'Stripe' });
  title(s, '9 Stripe APIs working together');
  const apis = [
    ['Customers', 'Created at sign-up with country and currency'],
    ['Prices', 'currency_options: USD, GBP, EUR, CAD, AUD'],
    ['Checkout', 'Hosted payment in the buyer\'s currency'],
    ['Payment Intents', 'Manual capture, partial capture, cancel'],
    ['Webhooks', 'Drive the coach\'s live activity feed'],
    ['Disputes', 'Evidence submitted automatically'],
    ['Promotion codes', 'Coach referral code, first order only'],
    ['Payment Links', 'A booking link and QR code per coach'],
    ['Billing meters', 'Every delivery counted per player'],
  ];
  apis.forEach(([h, b], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 0.6 + col * 4.1, y = 1.6 + row * 1.7;
    card(s, x, y, 3.8, 1.45, `API ${i + 1} card`);
    s.addText(h, { x: x + 0.25, y: y + 0.2, w: 3.3, h: 0.45, fontSize: 20, bold: true, color: C.accent1, margin: 0, isTextBox: true, objectName: `API ${i + 1} name` });
    s.addText(b, { x: x + 0.25, y: y + 0.7, w: 3.3, h: 0.6, fontSize: 14, color: C.text2, margin: 0, valign: 'top', isTextBox: true, objectName: `API ${i + 1} use` });
  });
  s.addNotes('Stripe is the system of record: every review lives on its Payment Intent, so there is no separate database. The rarer ones to call out: partial capture, Disputes, Payment Links and Billing meters.');

  // 7 · Evals and next
  pres.addSection({ title: 'Proof and next' });
  s = pres.addSlide({ masterName: 'Dark title only', sectionTitle: 'Proof and next' });
  title(s, 'Proven on every payment', true);
  s.addText('23/23', { x: 0.6, y: 1.6, w: 4.6, h: 1.6, fontFace: 'Cambria', fontSize: 88, bold: true, color: '6FCF97', margin: 0, isTextBox: true, objectName: 'Evals stat' });
  s.addText('evals passing on the live site', { x: 0.6, y: 3.2, w: 4.6, h: 0.5, fontSize: 18, color: 'D6D4F0', margin: 0, isTextBox: true, objectName: 'Evals label' });
  const checks = ['Never charged without a delivered review', 'Never charged more than authorised', 'Never charged after 48 hours', 'Released holds charge nothing', 'Late rush charged without the fee', 'Every dispute answered with evidence'];
  s.addText(checks.map((t, i) => ({ text: `PASS   ${t}`, options: { breakLine: i < checks.length - 1 } })), { x: 5.8, y: 1.65, w: 6.9, h: 2.9, fontSize: 17, color: C.background1, paraSpaceAfter: 6, margin: 0, valign: 'top', isTextBox: true, objectName: 'Eval checks' });
  s.addText('Next: the same engine for fitness form checks, and a monthly club plan billed from the meter', { x: 0.6, y: 5.0, w: 12.1, h: 0.6, fontSize: 20, bold: true, color: C.background1, margin: 0, isTextBox: true, objectName: 'Next' });
  s.addText('checkmate-reviews-production.up.railway.app   ·   github.com/suprith-hub/checkmate-reviews', { x: 0.6, y: 5.9, w: 12.1, h: 0.5, fontSize: 16, color: 'B8B6D6', margin: 0, isTextBox: true, objectName: 'Links' });
  s.addNotes('Twenty-three evals check every real payment in the sandbox. Players pay only for reviews they get, and coaches get paid the moment they deliver. Next: fitness form checks on the same engine.');

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);
})().catch((e) => { console.error(e); process.exit(1); });
