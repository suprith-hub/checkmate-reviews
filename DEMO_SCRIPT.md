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

## B. Demo (about 2 minutes)

**1. Problem (15s)**
"Chess.com's Game Review tells you the blunder. Our coach tells you the habit behind it, and you only pay when they do. Club players in the UK and US send one game to a coach at Battle Chess Skool in Bengaluru, an academy with students in 20 countries."

**2. Player signs up and pays (30s)** in Window 1
- Sign up as a UK player. "Prices switch to pounds: clean local prices in five currencies."
- Paste the game, add rating `1200` and a question. Pick **Deep review**, tick **Rush**.
- In Checkout: point to **£16**, the **Add promotion code** box (type `ARJUN50` to show 50% off; optional) and the message above Pay.
- Pay with 4242. Status page: **held**. "My card is authorised, not charged." In Stripe: **Uncaptured**.

**3. Coach is late on the rush, and the software makes it right (30s)** in Window 2
- The game appears with the rating, the question and an analysis-board link. Point to the webhook lines in "Live Stripe activity".
- Click **"fast-forward 13 hours (miss the rush)"**. The badge says "Rush missed", and the button says "charge standard price only".
- Paste a short review and click **Deliver**.
- Window 1: **charged £12 instead of £16; the rush fee was released automatically**, plus the notes and a Stripe receipt link. In Stripe: **£16 authorised, £12 captured**.
- "Partial capture: the coach was late, so the rush fee went back. Nobody had to ask."

**4. No review means no charge, and even the coach can't charge (20s)**
- Window 1: send a second game (Quick). Pay with 4242.
- Window 2: **"fast-forward past the deadline"**. Status **released**, "you were not charged". In Stripe: **Canceled**.
- "After 48 hours the server refuses to charge, even if the coach clicks Deliver."

**5. The coach is protected too (15s)**
- "If a player tells their bank 'I never got it', the delivered review is sent as evidence automatically, using Stripe's Disputes API." (Optional live proof: pay a third game with `4000 0000 0000 0259` and deliver. Within about a minute the feed shows "dispute opened… evidence sent", and Stripe shows the dispute **Under review**.)
- Point to **Your booking link** and the QR code: "Each coach shares this on WhatsApp or on a tournament flyer in London. Same rules."

**6. Close (10s)**
"Customers, five-currency Prices, Checkout, manual and partial capture, webhooks, Disputes, promotion codes, Payment Links and a Billing meter, working together. 23 evals check on every payment that the rules were never broken. Players only pay for reviews they get, and coaches get paid the moment they deliver."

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
