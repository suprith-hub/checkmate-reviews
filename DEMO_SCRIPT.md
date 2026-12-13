# Run it and demo it

**Live:** https://checkmate-reviews-production.up.railway.app · **Coach:** /coach.html
Test card: `4242 4242 4242 4242`, any future date, any CVC, any UK address (pick a suggestion).
Dispute test card: `4000 0000 0000 0259` (opens a dispute when the payment is captured).

## A. Set up (5 minutes before you present)
1. **Window 1 (player):** the live site in a normal window.
2. **Window 2 (coach):** `/coach.html` in a **private/incognito** window, side by side.
3. **Tab 3:** Stripe Dashboard → Sandbox → **Payments**.
4. Wake the site: open both pages once. Check the coach page badge says "Webhooks connected" or "Webhooks live".
5. Use a **new email** for the demo player (e.g. `demo1@example.com`). The referral code only works on a first order, and a fresh player keeps "My reviews" clean.
6. Have a game ready to paste. A Lichess or Chess.com game link works, or use the sample PGN already in the box.

## B. Live demo (about 2 minutes): say the wow, name the Stripe API, end on evals

**1. Hook (15s)**
"Chess.com's engine tells you the blunder. A human coach tells you the habit behind it. Club players abroad send one game to a coach at Battle Chess Skool in Bengaluru, and pay only when the review arrives. Built on **nine Stripe APIs**, with **23 evals passing**."

**2. Player signs up and pays (30s)** in Window 1
- Sign up, United Kingdom. Say: "**Stripe Customer** created. **Prices** in five currencies with currency_options, so it's £4, not £3.94."
- Keep the sample game, rating `1200`, a question, **Deep review + Rush**. Say: "Chess.com and Lichess links work too, and every PGN is validated move by move."
- Checkout: "**Stripe Checkout** in pounds, **promotion codes**" (optionally type `ARJUN50`), "and the rule is right above Pay."
- Pay with 4242. **WOW #1:** "The card is **held, not charged**: a **manual-capture Payment Intent**." Show **Uncaptured** in Stripe.

**3. WOW #2: late rush, automatic discount (30s)** in Window 2
- Point to the rating, the question, the analysis-board link and the **webhook** lines in the live feed.
- Click **fast-forward 13 hours (miss the rush)**, write one line, click **Deliver**.
- Window 1 shows **£12 instead of £16**. Say: "**Partial capture**: the coach was late, so the rush fee was released automatically. Nobody had to ask." Show £16 authorised and £12 captured in Stripe.

**4. Trust rule (20s)**
- Window 1: send a Quick game and pay. Window 2: **fast-forward past the deadline**. It shows **Released, not charged**.
- Say: "After 48 hours the **Payment Intent is cancelled**, and the server refuses any late charge."

**5. WOW #3: the coach is protected (15s)** in Window 2
- Point to the review marked **"disputed, evidence sent"**. Say: "If a player disputes, the **Disputes API** answers with the delivered review automatically."
- Point to the QR code. Say: "Each coach shares a **Payment Link** and QR code. Every delivery is counted on a **Billing meter**."

**6. Close on evals (10s)**
"**23 of 23 evals pass**, and they check every real payment: never charged without a review, never more than authorised, never after the deadline. Players pay only for reviews they get, and coaches get paid the moment they deliver."

**The nine Stripe APIs, if asked:** Customers · Prices (currency_options) · Checkout · Payment Intents (manual + partial capture) · Webhooks · Disputes · Promotion codes · Payment Links · Billing meters.

## Cross-border story: the main points to say

| Moment | What the judge sees | What you say |
|---|---|---|
| Sign-up | Pick **United Kingdom**, then **United States**: prices flip between **£4 / £12** and **$5 / $15** | "A buyer abroad pays in their own currency, at a clean local price. Stripe **Prices with currency_options**, five currencies. India isn't even offered: this is an export." |
| Checkout | Stripe-hosted page in **GBP** with a UK billing address | "Stripe **Checkout** handles international cards, 3D Secure and the billing details an Indian exporter needs. We never touch card data." |
| Pay | Status: **held** | "Trust across borders: a UK parent paying a coach 8,000 km away risks nothing. The card is only **authorised**." |
| Deliver | **Charged** plus a Stripe **receipt** | "Money moves only when the work crosses back. The academy in Bengaluru is paid on delivery, with no invoices or wires." |
| Late or no review | **£12 instead of £16**, or **released** | "The rules are enforced by software, not by trust in a stranger: **partial capture** and **cancel**." |
| Dispute | **Disputed, evidence sent** | "Cross-border chargebacks usually kill small exporters. Ours are answered automatically with the delivered review." |
| Booking link | **QR code** | "A coach puts this on a flyer at a London tournament: the same rules, in the player's currency." |

**One line to close the cross-border point:** "A player in London and a coach in Bengaluru who've never met can trade a £4 service safely, because Stripe holds the card and our rules decide when money moves."

## C. If something goes wrong
- **A page looks stale:** refresh. Pages update every 3–5 seconds on their own.
- **Checkout asks for 3D Secure:** click "Complete" in Stripe's test window.
- **The referral code is refused:** that player already ordered. Use a new email, or skip it.
- **The site is slow on first load:** Railway is waking up. Wait 10 seconds.
- **Total fallback:** run locally (section D) and demo on `localhost:4242`.

## D. Run it locally
```bash
cd chessreview
npm install
cp .env.example .env        # paste your sk_test_ key into STRIPE_SECRET_KEY
npm start                   # http://localhost:4242 and /coach.html
npm test                    # 11 unit tests
npm run evals               # 23 evals against the running app and Stripe sandbox
```
