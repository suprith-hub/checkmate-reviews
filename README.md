# Checkmate Reviews

Club players abroad send one chess game to a coach at Battle Chess Skool (Bengaluru) and pay only when the annotated review arrives.

## The trust rule
- The player's card is **held** at upload (Checkout with `capture_method: manual`).
- The card is **charged** only when the coach delivers the review (`paymentIntents.capture`).
- If no review arrives within 48 hours (12 for rush), the hold is **released automatically** (`paymentIntents.cancel`).

## Stripe products used
Checkout, Payment Intents with manual capture, webhooks (`checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.canceled`).

## Run it
```bash
npm install
cp .env.example .env            # add your sk_test key
stripe listen --forward-to localhost:4242/webhook   # copy the whsec_ into .env
npm start
```
Player page: http://localhost:4242 · Coach queue: http://localhost:4242/coach.html
Test card: 4242 4242 4242 4242, any future date, any CVC.
