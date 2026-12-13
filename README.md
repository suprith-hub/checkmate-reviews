# Checkmate Reviews

**Demo video (1:55):** [demo/checkmate-reviews-demo.mp4](demo/checkmate-reviews-demo.mp4) · **Live:** https://checkmate-reviews-production.up.railway.app

**One chess game, reviewed by a coach in Bengaluru. You pay only when the review arrives.**

Club players in the US, UK, Europe, Canada and Australia want a strong coach to look at *one* game, but coaching is sold as monthly courses. Checkmate Reviews lets them send a single game to a coach at Battle Chess Skool (an academy in Bengaluru with students in 20 countries) for $5–$15, in their own currency.

## The rule the software enforces
| Moment | What happens in Stripe |
|---|---|
| Player sends a game | Checkout in the player's currency, Payment Intent with `capture_method: manual`. The card is **authorised, not charged**. |
| Coach delivers the annotated review | The notes are written to the Payment Intent, then `paymentIntents.capture`. The player is **charged** and gets a Stripe receipt. |
| Rush review delivered after the 12h promise | `paymentIntents.capture` with `amount_to_capture` = standard price. The rush fee is **released automatically** (partial capture). |
| No review within 48h | `paymentIntents.cancel`. The hold is **released**. After this the coach *cannot* charge, even by clicking Deliver. |

The academy sells its own coaching service to its own customers and is the merchant of record. Nothing is held for or paid out to third parties.

## Stripe products working together
1. **Customers**: sign-up creates a Stripe Customer with the player's country and currency.
2. **Products and Prices with `currency_options`**: one Price per item with clean amounts in USD, GBP, EUR, CAD and AUD (e.g. £4 / €5 / $5, not converted odd amounts).
3. **Checkout** with the player's currency, a rush add-on line item, and custom text on the pay button explaining the hold.
4. **Payment Intents with manual capture**: authorise, then capture on delivery or cancel on timeout.
5. **Webhooks**: `checkout.session.completed`, `payment_intent.amount_capturable_updated`, `payment_intent.succeeded`, `payment_intent.canceled` and `customer.created` drive the coach's live activity feed. On a public host the app registers its own webhook endpoint when it starts.
6. **Billing meter**: every delivered review records a `chess_review_delivered` meter event for the player. This is the basis for a monthly club plan for heavy users.
7. **Receipts**: the player gets the Stripe receipt link once charged.

8. **Disputes API**: disputes are answered automatically with the delivered review as evidence (never for an undelivered one).
9. **Coupons and promotion codes**: coach referral code `ARJUN50`, first orders only, capped redemptions.
10. **Payment Links**: a booking link and QR code per coach, with manual capture and a game-link custom field.

## Tests and evals
```bash
npm test                      # 11 unit tests: parsing, guardrails, partial capture, dispute evidence
npm start & npm run evals     # 23 evals against the app and the Stripe sandbox, incl. trust-rule checks on every payment
EVAL_BASE_URL=https://checkmate-reviews-production.up.railway.app npm run evals   # same checks on the live site
```

Stripe is the system of record: each review lives on its Payment Intent (status and metadata), so the app needs no database and survives restarts.

## Who pays and how much
- **Players**: club players and juniors' parents abroad. Quick review $5 / £4 / €5, deep review $15 / £12 / €14, rush add-on +$5.
- **The academy**: gets paid the moment a coach delivers, with no chasing invoices and no refunds to process for late work.

## Run it locally
```bash
npm install
cp .env.example .env      # add your sk_test_ key
npm start
```
Live: https://checkmate-reviews-production.up.railway.app · Coach queue: https://checkmate-reviews-production.up.railway.app/coach.html

Local: http://localhost:4242 · http://localhost:4242/coach.html
Test card: 4242 4242 4242 4242, any future date, any CVC.

Locally, webhooks are optional: pages read state straight from Stripe. To see them locally, run `stripe listen --forward-to localhost:4242/webhook` and put the `whsec_` in `.env`.

## Deploy (Railway)
New Project from this GitHub repo, generate a domain, and set the `STRIPE_SECRET_KEY` environment variable. The public URL and webhook endpoint are detected and set up automatically.
