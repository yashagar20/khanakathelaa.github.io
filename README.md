# Khana Ka Thela

A food ordering app for street-food stalls. Customers browse thelas, order, track and rate. Owners run their menu, orders and table bookings.

## Run it

Needs Node 22.13 or newer.

    npm install
    npm run dev      # website on http://localhost:5173, API on port 4000
    npm test         # API tests

In development the app fills itself with sample thelas, reviews, half a year of past orders for the owner charts, and two logins, shown as buttons on the login page. Delete the `data` folder to start again.

## Free demo on Render

`render.yaml` sets up a public demo with sample thelas, demo logins and a pretend payment window. In Render choose New > Blueprint and pick this repository and the `food-app` branch. The free plan has no disk, so everything goes back to the samples whenever it restarts, and it sleeps when nobody visits. Do not take real orders on it.

## Put it online for real

    npm run build
    NODE_ENV=production PORT=4000 npm start

One Node server delivers both the website and the API, so it needs a host that runs Node and keeps a disk (a VPS, Render or Railway with a volume). GitHub Pages cannot run it.

- The site must be on HTTPS, or logins will not stick and browsers will refuse to share location.
- Production starts empty: no sample data or logins. Use "Open a thela" to add the first stall.
- `DB_PATH` sets where the database file lives. Back that file up.
- Behind a proxy, set `TRUST_PROXY=1` so login limits see real visitor addresses.

## Where things are

- `server/config.js`: city, delivery areas, fees, GST and coupons
- `server/pricing.js`: the one place a bill is worked out
- `server/app.js`: all API routes
- `server/google.js`: checks Google logins
- `server/insights.js`: numbers behind the owner charts
- `server/seed.js`: sample data
- `client/src`: the website
- `client/src/motion.js`: page slides, back arrows, the finder's opening (movement only, no fades)
- `client/src/collections.js`: the curated lists on the landing page
- `legacy/`: the original 2023 static site

## Phone login

Set `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` (the template must contain `##OTP##`) to send real codes. Without them, development shows the code on screen and production hides phone login.

## Live rider map

Pressing "Hand to rider" creates a secret link for that one order. The rider opens it on their phone, with no account, and shares their location. The customer sees them on the order page. The link and the last position are deleted when the order is delivered.

- Phones only share location over HTTPS, so on a real phone this works once the site is online. In development, the rider page has a "Simulate a ride" button.
- Sharing pauses while the rider's phone is locked or on another app. That is a limit of websites; only a native app can avoid it.
- Maps come from OpenStreetMap's free public server, which is fine for a small site but comes with no guarantee. With heavy traffic, change the tile address in `client/src/LiveMap.jsx` and the matching one in the security header in `server/app.js` to a paid provider.

## Online payment

Payments go through Razorpay. Copy `.env.example` to `.env`, fill in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`, and restart. Without keys, development uses a pretend payment window and production only offers payment on delivery.

Once the site is online, add a webhook in the Razorpay dashboard:

- Address: `https://your-site/api/pay/webhook`
- Events: `payment.captured` and `order.paid`
- Secret: any long random text, also set as `RAZORPAY_WEBHOOK_SECRET`

How it behaves:

- The thela sees an online order only after the server has confirmed the payment.
- Unpaid orders close after 15 minutes. Money that arrives later is refunded.
- If the customer cancels or the thela declines, the full amount is refunded automatically. Failed refunds are retried every five minutes while the server runs.
- All money lands in your one Razorpay account. Paying each thela its share is not automated.

## Google login

Without a client ID, development uses a made-up Google account and production hides the button. To switch on the real one:

1. In [Google Cloud Console](https://console.cloud.google.com/auth/clients), create a project and set up the consent screen.
2. Create a client of type "Web application".
3. Under "Authorised JavaScript origins" add `http://localhost`, `http://localhost:5173` and your live address, such as `https://example.com`. Leave the redirect list empty.
4. Put the client ID in `.env` as `GOOGLE_CLIENT_ID` and restart. No secret is needed.

If someone's Google email already has a password account here, they enter that password once to connect the two.

## Owner dashboard

Found at `/owner`: sales compared with the period before, busy hours, bestsellers, a live order board that rings, kitchen slips, menu photos, table requests and review replies. Photos are shrunk in the browser and kept in the database, so backing up `data/thela.db` keeps everything.

Browsers only allow the ring after one click on the page. Keep the dashboard open in a tab during service.

## Credits

Card and cart styling is inspired by [Zomato UI Kit](https://www.figma.com/community/file/1416027144584567414/zomato-ui-kit) by Saurav (CC BY 4.0). This project is not connected to Zomato.
