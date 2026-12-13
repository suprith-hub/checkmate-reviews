# Team brief: Checkmate Reviews (read before the demo)

**Live:** https://checkmate-reviews-production.up.railway.app
**Coach page:** https://checkmate-reviews-production.up.railway.app/coach.html
**Code:** https://github.com/suprith-hub/checkmate-reviews
**Track:** Micro-Transactions ("Chess game reviews by the game" in the organisers' PDF)
**Deadline:** submit by 2:00 PM (scan the QR code at the venue and paste the live link). Walk a mentor through it before then.

## The 10-second pitch
> "Chess.com's Game Review tells you the blunder. Our coach tells you the habit behind it, and you only pay when they do."

Club players in the UK, US, Europe, Canada and Australia send **one game** to a coach at **Battle Chess Skool, Bengaluru** (students in 20 countries; we built their management system, so they're a real customer). They pay £4–£12 in their own currency. **Their card is held, not charged, until the review arrives.**

## The problem
- Club players want a strong coach to look at *one* game. Coaching is sold by the hour or as monthly courses.
- Engines (Chess.com Game Review, Lichess) say *what* the best move was, not *why* you keep making the same mistake. That takes a human.
- Paying a coach abroad up front is a trust problem: "what if they never send it?"

## The trust rule (this is what judges reward)
| What happens | Stripe |
|---|---|
| Player sends a game | Checkout in their currency. The card is **authorised only** (manual capture). |
| Coach delivers the review | The notes are saved, then the payment is **captured**, and the player gets a Stripe receipt. |
| Rush review delivered after the 12-hour promise | Only the standard price is captured (**partial capture**). The rush fee is released automatically. |
| No review in 48 hours | The hold is **released automatically**, and the player pays nothing. |
| Coach tries to charge after the deadline | **The server refuses.** The software won't break the rule. |

## Stripe products working together (judges score "depth")
1. **Customers:** sign-up creates one, with the player's country and currency.
2. **Products and Prices with `currency_options`:** clean prices in USD/GBP/EUR/CAD/AUD (£4, not a converted £3.94).
3. **Checkout:** in the player's currency, with a rush add-on line and custom text above Pay explaining the hold.
4. **Payment Intents with manual capture and partial capture:** authorise, then capture in full, capture part (late rush), or cancel.
5. **Webhooks:** feed the coach page's "Live Stripe activity" panel. The app registers its own webhook on deploy.
6. **Billing meter:** each delivered review records a meter event per player (basis for a future monthly club plan).
7. **Receipts:** a Stripe receipt link appears on the player's page once charged.
8. **Stripe is the database:** each review lives on its Payment Intent, so no separate DB and nothing lost on restart.

## Who pays and how much
- **Players:** Quick review £4 / $5 / €5 · Deep review £12 / $15 / €14 · Rush (12 hours) +£4 / +$5.
- **The academy:** paid the moment a coach delivers, with no unpaid invoices to chase and no refunds to process.

## Demo flow (under 2 minutes, two windows side by side)
Left: the live site (player). Right: `/coach.html`. Keep a Stripe dashboard tab open on Payments (Sandbox).
1. **Problem (15s):** the pitch above.
2. **Player (30s):** sign up as a UK player and point out that prices switch to £. Send a game, choose Deep and Rush. Checkout shows £16 and the hold message. Pay with **4242 4242 4242 4242**, any future date, any CVC, and a UK address. The status shows **held**, and the dashboard shows **Uncaptured**.
3. **Coach (30s):** the game appears in the queue with a countdown, and webhook lines appear in the activity panel. Paste a review and click **Deliver**. The player's page shows **charged**, the notes and a receipt. The dashboard shows **Succeeded**.
4. **The trust rule (30s):**
   - **The wow:** on the first (rush) game, click **"fast-forward 13 hours (miss the rush)"** *before* delivering. The badge turns to "Rush missed", and Deliver says "charge standard price only". Deliver: the player is charged £12, not £16, and the £4 is released. Show the payment in Stripe: £16 authorised, £12 captured. "The coach was late, so the software gave the rush fee back. Nobody had to ask."
   - Then send a second game and click **fast-forward past the deadline**. It shows **released**, and "you were not charged". "After 48 hours even the coach can't charge."
5. **Close (10s):** "Players only pay for reviews they get; the academy gets paid the moment a coach delivers."

## Wow factors (status)
- ✅ **Built:** the hold, then charge on delivery, then auto-release, plus the late-charge refusal (the hard trust rule).
- ✅ **Built:** five currencies with clean local prices; webhooks visible live; a Billing meter per review.
- ✅ **Built and tested:** *late rush means the rush fee is dropped automatically*, using **partial capture** (`amount_to_capture`). A rush review delivered after 12 hours is charged the standard price, and Stripe releases the rush part of the hold. Tested: £8.00 authorised, £4.00 captured, £4.00 released.
- ✅ **Built and tested: automatic dispute defence.** If a player tells their bank "I never got it", the delivered review is sent as evidence automatically (Disputes API). Tested with Stripe's dispute card: the dispute opened and evidence was submitted with no clicks. **Line: "The hold protects the player. The delivered review protects the coach."**
- ✅ **Built:** coach referral code **ARJUN50** (50% off a first game; first orders only, capped redemptions).
- ✅ **Built:** coach **booking link and QR code** (Payment Link) on the coach page, for WhatsApp, Instagram and tournament flyers. Same hold rules.
- ✅ **Built:** paste a **Chess.com or Lichess link** or the PGN (validated move by move), the player's **rating and question**, and an **analysis-board link** for the coach.
- ✅ **Tests:** 11 unit tests plus 23 evals, all passing on the live site. The evals check that the trust rules were never broken on any real payment in the sandbox.
- If asked "what's next": a monthly club plan for frequent players, billed from the meter we already record; Chess.com/Lichess link import; an interactive board for the review.

## Likely judge questions
- **"Isn't this escrow?"** No. The academy sells its *own* coaching to its *own* customers and is the merchant of record. It's a standard card authorisation, captured on delivery. No money is held for or passed to a third party. **Never say "escrow" or "marketplace".**
- **"Why Micro-Transactions?"** We sell the smallest useful unit of coaching (one game, the price of a coffee) instead of a £100+ monthly course. The hold is what makes a small purchase from a stranger abroad safe.
- **"Why PGN and not video?"** PGN is the standard text record of a chess game, exported from Chess.com (Share → PGN) or Lichess. Coaches review moves on an analysis board; a video adds nothing for chess.
- **"Why not Metronome?"** This problem's suggested products are manual capture, Checkout and webhooks. Usage billing comes in with the club plan, and the meter is already counting reviews per player.
- **"Cross-border?"** Sign-up only offers countries outside India; prices are in five currencies; payment is by international card through Checkout.
- **"Real customer?"** Battle Chess Skool. We built their management system, and they already teach students in 20 countries.

## Things to know before demoing
- The coach queue may show older test games: our laptop and the live site share one Stripe sandbox. That's fine.
- Checkout asks for a billing address (an Indian Stripe account requires it for international payments). Use any UK address.
- If a page looks stale, refresh. The pages update every few seconds on their own.
