# Checkmate Reviews: submission notes

**Live link:** https://checkmate-reviews-production.up.railway.app · **Code:** https://github.com/suprith-hub/checkmate-reviews
**Track:** Micro-Transactions · **Problem:** "Chess game reviews by the game"

## One line
Club chess players in the UK, US, Europe, Canada and Australia send one game to a coach at Battle Chess Skool in Bengaluru, and their card is charged only when the annotated review arrives.

## The customer
- **Who pays:** club players and parents of junior players abroad who want a strong coach to look at one game, not a monthly course.
- **How much:** Quick review £4 / $5 / €5, Deep review £12 / $15 / €14, plus a 12-hour rush add-on (+£4 / +$5).
- **The business:** Battle Chess Skool, a Bengaluru academy that already teaches students in 20 countries. I built the academy's management system, so this would sell to their existing international students first. The academy sells its own coaching to its own customers. It is not a marketplace, and nothing is held for or paid out to third parties.

## The rule the software enforces
1. When the player sends a game, the card is **authorised, not charged** (Checkout with a manual-capture Payment Intent).
2. When the coach delivers the review, the notes are written to the Payment Intent, then the payment is **captured**.
3. Rush orders promise delivery in 12 hours. If a rush review is late, only the standard price is captured (**partial capture**) and the rush fee is released automatically.
4. If there is no review within 48 hours, the authorisation is **cancelled** and the player pays nothing. After that the coach **cannot** charge: the Deliver button is refused by the server. The deadline is checked on every read and by a background sweep, so it holds even if nobody opens the app.

## How we used Stripe (several products working together)
- **Customers:** sign-up creates a Stripe Customer with the player's country and currency.
- **Products and Prices with `currency_options`:** one Price per item, set by hand in USD, GBP, EUR, CAD and AUD, so players see £4 and not a converted £3.94.
- **Checkout:** in the player's currency, with a rush add-on line item and custom text above the Pay button explaining the hold.
- **Payment Intents with manual capture and partial capture:** authorise at checkout, capture on delivery, capture only the standard price when a rush review is late (`amount_to_capture`), cancel on timeout.
- **Webhooks:** `checkout.session.completed`, `payment_intent.amount_capturable_updated`, `payment_intent.succeeded`, `payment_intent.canceled` and `customer.created` drive the coach's live activity feed. The app registers its own webhook endpoint when it deploys.
- **Billing meter:** each delivered review records a `chess_review_delivered` event for the player. This is the basis for the next step: a monthly club plan for frequent players.
- **Receipts:** the player gets the Stripe receipt link as soon as they are charged.
- **Stripe as the database:** every review lives on its Payment Intent (status plus metadata), so the app keeps no database of its own.

## Why it's built for customers outside India
Sign-up offers only countries abroad. Prices are set in five currencies, and everything is paid by international card through Checkout.

## What's next
A monthly club plan billed from the meter (e.g. 4 reviews a month), voice-note uploads, and the academy's own coaches signing in.
