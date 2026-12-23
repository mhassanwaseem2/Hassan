# VYBORA order system

## Included
- Existing VYBORA storefront with checkout wired to `POST /api/orders`
- Express backend and SQLite order database
- Admin login at `/admin.html`
- Admin order list, customer/delivery details, totals, payment method and status updates
- WhatsApp click-to-chat notification after a customer successfully places an order

## Run locally
1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env`.
4. Generate an admin password hash:
   `npm run make-admin-hash -- "YourStrongPassword"`
   Copy the printed hash into `ADMIN_PASSWORD_HASH`.
5. Set a long random `JWT_SECRET`.
6. Set `WHATSAPP_NUMBER` to your business WhatsApp number in international digits-only format, e.g. `923001234567`.
7. Run `npm start`.
8. Open `http://localhost:3000` for the store and `http://localhost:3000/admin.html` for the admin dashboard.

## WhatsApp behaviour
After an order is saved successfully, the customer's browser opens a pre-filled WhatsApp message to the business number. The customer or store operator must press Send in WhatsApp. This is click-to-chat, not automatic server-to-server delivery. Automatic WhatsApp notifications require a WhatsApp Business Platform/Cloud API setup, verified business assets and access token.

## Before going live
- Deploy this Node app to a Node.js host with persistent disk/storage for `vybora.sqlite`.
- Use HTTPS.
- Configure strong credentials and keep `.env` private.
- Configure backups for the SQLite database.
- Add a real payment gateway if online card/wallet payments are required.
- Review local privacy, tax, shipping and consumer requirements.
- Current demo product prices are sent from the storefront. For a production store, products and prices should be stored and validated server-side rather than trusted from the browser.
- Do not use this starter as a production payment system without security review, rate limiting, CSRF/origin protections, server-side product catalog and operational monitoring.
