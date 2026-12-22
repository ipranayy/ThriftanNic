# THRIFTANNIC

The browser preview is for practising with sample stock. Changes stay in the browser you used. Use the seller link in the footer or open /#seller. Reset demo restores the sample listings. Use sample details only. Add an item, choose Guest checkout and tap Simulate payment. The seller can see that order in Orders. Demo payments run entirely in this browser and use a fictional address. WhatsApp only shows a draft.

To try custom orders, open **Request a piece → Use sample profile → Use a sample photo**. Add a size, budget and description and send the sample request. In the same browser, open **Seller dashboard → Requests → Add photos & quote**. Use a sample photo and quote a total including delivery. Return to the shop and open **My account → Requests** to accept the offer and simulate checkout. Use fictional data throughout. Anyone using that same browser can open both demo views.

The production build starts with an empty catalogue. It needs its own Cloudflare account settings, shop number and product photos. The stock in the preview will never appear in production. Both builds include a generated campaign photo which the owner can replace in Store settings.

## One-time setup for the person helping with launch

1. Unzip the project. In the empty GitHub repository choose **uploading an existing file**. Drag the extracted contents into GitHub and commit to the main branch. Check that the top level includes package.json, index.html, wrangler.jsonc and the src, public, test, server, migrations and sample folders. Upload the included .gitignore too if your file picker shows it. Never upload account credentials.
2. Use a Cloudflare account the business controls. Create a D1 database named **thriftannic**. In its SQL console apply each file in order, including all indexes, exactly once. Start with migrations/0001_inventory.sql, then migrations/0002_orders.sql and finally migrations/0003_customers.sql. For an existing database, back it up and apply only missing files. Migration 0003 adds columns and must never be run twice. Create a Workers KV namespace named **thriftannic-photos**.
3. Edit wrangler.jsonc. Replace the hyphenated zero value in database_id with the D1 ID and the other zero value in kv_namespaces with the KV namespace ID. Leave the binding names DB and PHOTOS as written. Commit that change.
4. In Workers & Pages connect the repository as a Worker named **thriftannic** with the repository root as its working directory. Use Node 24, build command `npm test && npm run build` and deploy command `npx wrangler deploy`. If needed, set the build variable NODE_VERSION to 24. A production deploy creates a public storefront. Wait until the owner is ready before starting it. Skip any paid plan upgrades unless the owner specifically approves them.
5. Connect the shop domain to the Worker. In Cloudflare Zero Trust add a self-hosted Access application on the shop hostname for /admin and its subpaths. Check coverage of /admin, /admin/, /admin/api/inventory, /admin/api/orders, /admin/api/requests and /admin/api/reference/* including uploads. Keep the public shop accessible. Enable email one-time PIN login and allow only the seller's email address. Copy the application audience tag and the team domain.
6. Add these three **runtime secrets** in the Worker settings. Save and deploy the updated settings. The seller endpoints reject requests until a valid Access session and matching settings are present.

| Name | Value |
| --- | --- |
| SELLER_EMAIL | Store owner's exact login email |
| ACCESS_ISSUER | Full team URL such as https://your-team.cloudflareaccess.com without a trailing slash |
| ACCESS_AUD | Application audience tag from the Access application |

7. Open /admin/ on the shop domain. Sign in as the owner, then use the sliders icon to set the public WhatsApp business number including country code, shipping, returns, and homepage photo. Keep the models on the right side of a landscape image. The header uses the left side for text. Leave the announcement blank unless you have news.
8. Test first with one real item. In a signed-out window, confirm /admin/ requires sign-in, the inventory API is protected and the public store works. Check the amount, recipient and text in WhatsApp without sending. Try a hold, release and sale. Verify the product leaves the available rack and the banner stops. Review the store on the owner's phone before sharing the link.
9. Keep the domain, billing, store email, Cloudflare and recovery methods with the owner. If a helper uploaded to their personal GitHub, transfer the repository to an account the owner controls, reconnect the build there and check one successful build before removing helper access. The seller uses /admin/ for daily work.

## Owner's quick guide

- **Add piece** accepts one to five photos. Use the best shot as the cover. Set the real original price in rupees, size, condition, measurements and any flaws. Indicate whether shipping is included.
- **Save draft** lets you prepare several pieces. In **Drafts**, use **Publish** or **Publish selected** whenever you like. Treat inventory photos as public even before publishing.
- **Promote** lets you highlight a piece without discounting it. Set 10%, 25%, 50% or any whole percentage from 1 to 99. Review the price before saving. Select multiple items to change them together. Switch off Discount to return to the original price.
- **Show in moving banner** advertises an active discount. Set an end time in India to show a deadline. The automatic banner stops when the discount expires or the piece is no longer available. A manually typed store announcement stays until you edit it.
- **Hold 15 min** sets a temporary reservation when you agree one in chat. The bag and the WhatsApp draft never reserve anything. Check the item code and price in your dashboard before accepting payment. Use **Mark sold** when confirmed. For online payments use Orders instead.
- **Sold** holds the public archive. Keep original photo backups. If you run low on space, remove older sold listings you no longer want. Unreferenced uploads older than seven days are eligible for daily cleanup. Recently uploaded photos may take time to appear everywhere.
- Check Cloudflare usage from time to time. The app has a 900 MB photo limit and a 1.4 MB catalogue limit. Provider usage limits and domain renewals still apply. No particular monthly cost is guaranteed.

### Departments, favourites and event sales

- Set **Department** to Men, Women or Unisex when adding or editing a piece. The garment category, such as Jackets, stays separate. Existing pieces without a department appear under Unisex until edited.
- The heart in the shop header opens **Favourites**. Guest favourites stay on the device. After signing in, open Favourites to add them to the account. Saved pieces do not reserve stock.
- Open **Event sale** in the dashboard to prepare one reusable event. Name it, upload your finished banner using **Choose campaign photo**, and select pieces. Use **Remove photo** first to replace previous artwork. Only use artwork suitable for public viewing. Keep any dates or prices printed in the image consistent with the settings.
- Set a whole percentage from 1 to 99 or leave the discount blank to keep existing prices. If an item already has a discount, the higher percentage applies. Set an optional end time in India. You can save the event hidden until ready.
- Turn on **Show event in shop** and choose **Save & publish event**. A selected live piece appears in both Shop all and the event menu with the same stock and price. Drafts stay hidden until published. Sold pieces leave the event. The event link ends with `/#event` and always opens the current event.
- Switch off the event and save to hide it while keeping your settings. Expiry removes its discount and menu automatically. New visitors see updates immediately. Open storefronts refresh the catalogue about once a minute. A payment link already issued keeps its original amount for the existing checkout.
- For a new festival, edit the event name and artwork, clear the previous selection and choose the new pieces. No new database migration is required for these features.

### Custom orders

- Check **Requests** for new reference photos, preferred size, budget and contact details. Use **Start sourcing** when looking for a match. Close requests you cannot fulfil. Check the dashboard regularly. The shop does not send automatic alerts for new requests or quotes.
- Keep the proposed piece aside for one customer. Do not also list it in the public catalogue or quote it to someone else. The two stock lists are independent.
- Use **Add photos & quote** to show the actual garment, its measurements, wear and the total price including shipping. The customer can accept or decline under **My account → Requests**. An accepted quote still needs payment. Check **Orders** before packing. If you handle a sale outside the payment system, check funds separately and close the request.
- For paid orders, enter the courier and tracking number when marking the parcel shipped. Customers who ordered while signed in can see tracking in **My account → Orders**. Send tracking to guest buyers yourself.

## Customer sign-in and private photos

1. Set SHOP_ORIGIN to the shop's exact HTTPS origin without a trailing slash. Use a Google Cloud project owned by the shop. Configure the OAuth consent screen, support contact, privacy information and test users. Create a web application OAuth client with the exact redirect URI `https://YOUR-SHOP-DOMAIN/api/auth/callback`. Use separate credentials and redirect URIs for testing and production.
2. In Worker runtime secrets set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Deploy the settings. Test sign-in, sign-out, a saved piece, a saved address and a request with two different test accounts. Confirm that a photo link from one customer is inaccessible while logged out and when signed in as the other. Check seller access separately. Enable the production audience in Google when ready.
3. Ordinary checkout works for guests. Requests require sign-in. A profile can hold up to three saved addresses, a wishlist and orders placed while signed in. A guest order is not linked to a profile by matching an email address. Sessions expire after 30 days.
4. Review privacy and deletion arrangements before collecting customer data. The shop stores request photos separately in D1. Ask for clothing photos only. Monitor D1 storage separately from the inventory photo limit. Daily cleanup removes unattached uploads after one day, closed or declined requests after 30 days and shipped requests after 60 days, including attached photos. Open requests and saved profiles persist until resolved or removed. Agree who will handle requests to delete an account manually.

## Razorpay and delivery

The preview simulates checkout. In production, Razorpay checkout stays off until all five runtime settings below are present. WhatsApp still works on its own. The owner should control Razorpay, complete onboarding under the correct business category and provide the store website for live activation. Confirm applicable charges in the business dashboard. Check Payment Links charges, gateway fees, taxes and account terms before selling.

### Set up a test order first

1. Apply all three SQL migrations and deploy the Worker. Protect /admin/ and /admin/api/orders with Cloudflare Access. Check that a signed-out visitor cannot read any admin API. Leave the webhook path accessible to Razorpay.
2. Use a separate test store with sample inventory and a separate D1 database. Test payments mark pieces sold too. Generate test API keys in the owner's Razorpay Dashboard. Keep credentials in Cloudflare Worker runtime secrets. Never put secrets in GitHub, chat, screenshots or client JavaScript.
3. In Razorpay test mode create a webhook at https://YOUR-SHOP-DOMAIN/api/razorpay/webhook for payment_link.paid, payment_link.expired and payment_link.cancelled. Choose a separate strong webhook secret and set the same value on the Worker.
4. Set the five values below in the Worker settings and deploy. Open the shop on its configured domain. Use Store settings to enter the real shipping terms, returns and contact information. Review the privacy notice with the owner before collecting any personal information.
5. Complete a hosted checkout in Razorpay test mode with fictional delivery details. Confirm the dashboard says paid, the shop shows the same total, the seller sees the address, and a second buyer cannot take the same piece. Also test leaving a link unpaid and confirm the piece reappears after Razorpay confirms expiry.
6. Once the account is approved and the test works, configure the production Worker separately using the live domain, live webhook and live keys. Use an empty production database with all three migrations and add the owner's real inventory. Leave payment disabled if verification fails. Never switch keys on a store while payments are pending.

| Worker setting | Value |
| --- | --- |
| SHOP_ORIGIN | Exact HTTPS shop origin without a trailing slash, for example https://shop.example.com |
| RAZORPAY_MODE | test for staging, live only on the approved production store |
| RAZORPAY_KEY_ID | Matching API key ID for this mode |
| RAZORPAY_KEY_SECRET | Matching API key secret |
| RAZORPAY_WEBHOOK_SECRET | Secret created for this mode's webhook |

### Daily order handling

- Set a flat fee in rupees in Store settings. It is charged once per order if any piece needs shipping. Enter 0 to cover delivery for all orders. A blank fee routes such orders to chat. A bag containing only shipping-included items always gets free shipping.
- Customers can check out as guests or sign in for Indian delivery addresses. The site checks mobile and PIN code format. Confirm serviceability and any address issues with the customer. The store never asks for a card number, UPI PIN or bank password.
- Razorpay hosts the payment page. The shop holds the pieces against that order while its 20-minute link is payable. The Worker verifies status, reference, currency and amount directly with Razorpay. A browser redirect or screenshot alone cannot mark anything sold. Webhook signatures are checked on the original request body.
- Check **Orders → Refresh** regularly. Paid orders appear first. Match the reference and amount with Razorpay before dispatch. Pack and send the parcel, then choose **Mark shipped**. The list displays up to 100 orders, prioritising unshipped paid orders. Courier booking and shipment notifications are manual. Handle refunds and disputes in Razorpay and relist returned stock manually when appropriate.
- A pending order can stay reserved past its deadline until Razorpay confirms the outcome. A scheduled job retries pending payments every five minutes. If a hold persists, check the payment link ID in Razorpay and review webhook delivery and keys. Avoid collecting a second payment. If a payment cannot be verified, contact the owner before dispatch.
- Delivery details go into the store database. The seller view shows them after payment. Confirmation of an unpaid cancellation or expiry clears them. A daily job removes the delivery fields 60 days after marking an order shipped. Pending or unshipped orders keep them until resolved. This cleanup only covers the app database. Review the retention period, backups and any separate courier or provider records before launch.

### Optional receipt email

Use a shop-owned Resend account and verify the sender domain. Set RESEND_API_KEY and ORDER_FROM (for example, orders@YOUR-SHOP-DOMAIN) as Worker secrets only if the owner wants email receipts. Leave both unset to skip this service. The checkout offers an optional email field when configured. The scheduled task checks every five minutes for confirmed live payments made on orders created in the past 23 hours. It retries unsuccessful sends within that window. Test mode and the demo send no email. Verify the sender with a controlled test before offering email receipts to customers. Monitor delivery failures in Resend.

## Local checks for developers

Use Node 24 and npm. The browser demo uses IndexedDB for stock and local storage for the shopping bag.

```sh
npm ci
npm test
npm run dev
```

Open the printed local URL. To check the production bundle and local database, stop the dev server and run the following.

```sh
npm run build
npx wrangler d1 migrations apply thriftannic --local
npx wrangler deploy --dry-run
```

The production Worker uses Cloudflare D1 for versioned stock, KV for compressed photos and Cloudflare Access for the seller. Inventory changes use a version check so a stale device cannot overwrite a more recent edit. Public prices are recalculated in integer paise before opening WhatsApp. The tests use local SQLite and simulated Razorpay responses. Seller login, Google sign-in, KV, WhatsApp, optional mail and the real Razorpay test integration still need checks on the shop domain.

## Reference links

- [Worker build settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- [D1 setup](https://developers.cloudflare.com/d1/get-started/) and [Workers KV setup](https://developers.cloudflare.com/kv/get-started/)
- [Access application paths](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)
- [Access token verification](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
- [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

- [Razorpay keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/)
- [Razorpay Payment Links](https://razorpay.com/docs/api/payments/payment-links/create-standard/)
- [Webhook events](https://razorpay.com/docs/webhooks/payment-links/) and [signature checks](https://razorpay.com/docs/webhooks/validate-test/)
- [Razorpay pricing](https://razorpay.com/pricing/)

- [Google web sign-in](https://developers.google.com/identity/openid-connect/openid-connect)
- [Resend domains](https://resend.com/docs/dashboard/domains/introduction) and [sending email](https://resend.com/docs/api-reference/emails/send-email)
