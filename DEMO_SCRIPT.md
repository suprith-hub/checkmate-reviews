# Demo video script (under 2 minutes)

Set up before recording: two browser windows side by side. Left: the live site's home page. Right: `/coach.html`. Have a Stripe dashboard tab open on Payments (Sandbox).

**0:00 – 0:15 · The problem**
"Club players in the UK and US want a strong coach to look at one game, but coaching is sold as monthly courses. Battle Chess Skool in Bengaluru already teaches students in 20 countries. Checkmate Reviews lets a player send one game and pay only when the review arrives."

**0:15 – 0:45 · Player signs up and pays**
Sign up as a UK player and point out that prices switch to pounds. Paste a game, pick Deep review and tick Rush. In Checkout, point to the £16 total and the message above the Pay button. Pay with 4242 4242 4242 4242.
"My card is authorised, not charged." Show the status page ("held"), then the Stripe dashboard, where the payment shows as **Uncaptured**.

**0:45 – 1:15 · Coach delivers, player is charged**
On the coach page, point to the countdown and the webhook lines in "Live Stripe activity". Paste the review and click Deliver.
The player's page switches to "charged" with the notes and a Stripe receipt link. In the dashboard the payment is now **Succeeded**, and the feed shows the Billing meter event.

**1:15 – 1:40 · The rule the software won't break**
Send a second game and click "fast-forward past the deadline". The status becomes "released", the player's page says they weren't charged, and Stripe shows **Canceled**.
"After the deadline, even the coach can't charge. The server refuses."

**1:40 – 1:55 · Close**
"Customers, multi-currency Prices, Checkout, manual capture, webhooks and a Billing meter work together. Players only pay for reviews they get, and the academy gets paid the moment a coach delivers."
