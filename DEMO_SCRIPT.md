# Demo video script (under 2 minutes)

Set up before recording: two browser windows side by side. Left: the live site's home page. Right: `/coach.html`. Have a Stripe dashboard tab open on Payments (Sandbox).

**0:00 – 0:15 · The problem**
"Club players in the UK and US want a strong coach to look at one game, but coaching is sold as monthly courses. Battle Chess Skool in Bengaluru already teaches students in 20 countries. Checkmate Reviews lets a player send one game and pay only when the review arrives."

**0:15 – 0:45 · Player signs up and pays**
Sign up as a UK player and point out that prices switch to pounds. Paste a game, pick Deep review and tick Rush. In Checkout, point to the £16 total and the message above the Pay button. Pay with 4242 4242 4242 4242.
"My card is authorised, not charged." Show the status page ("held"), then the Stripe dashboard, where the payment shows as **Uncaptured**.

**0:45 – 1:20 · Coach is late on the rush, and the software makes it right (the wow)**
On the coach page, point to the countdown and the webhook lines in "Live Stripe activity". Click **"fast-forward 13 hours (miss the rush)"**: the badge turns to "Rush missed", and Deliver changes to "charge standard price only". Paste the review and click Deliver.
The player's page shows the notes, a Stripe receipt link and "charged £12 instead of £16; the £4 rush fee was released automatically". In the dashboard: **£16 authorised, £12 captured**. "Partial capture: the coach was late, so the rush fee went back. Nobody had to ask." 

**1:20 – 1:40 · The rule the software won't break**
Send a second game and click "fast-forward past the deadline". The status becomes "released", the player's page says they weren't charged, and Stripe shows **Canceled**.
"After the deadline, even the coach can't charge. The server refuses."

**1:40 – 1:55 · Close**
"Customers, multi-currency Prices, Checkout, manual and partial capture, webhooks and a Billing meter work together. Players only pay for reviews they get, and the academy gets paid the moment a coach delivers."
