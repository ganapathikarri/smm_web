# nahealth.in frontend

Install Node.js 24 LTS and run the following in the directory containing package.json.

```sh
npm ci
npm run build
node --test security/links.test.mjs
npm audit
npm run dev
```

The Vite server listens on the loopback interface at port 5173. The development proxy routes /api to http://127.0.0.1:8081. Run the updated Spring Boot backend with the local profile and test credentials. Visit http://127.0.0.1:5173/admin for admin sign-in or the root path for the customer portal.

## Build settings

Only the three public variables listed in .env.example are permitted. For local development use .env.local. Remove legacy VITE_DEMO_MODE, VITE_DEV_PROXY_TARGET and VITE_ADMIN_* entries, including from Vercel project settings. Unrecognized VITE_ names fail the build.

- Leave VITE_API_BASE_URL empty for local development and the existing Vercel rewrite. For direct production requests use https://api.nahealth.in.
- Set VITE_GOOGLE_CLIENT_ID to the same public web OAuth client ID configured for the backend. If blank, the previous nahealth.in public web client ID is used. Verify the backend audience and Google authorized JavaScript origins match the deployed host.
- Leave VITE_PHASE5_ENABLED=false unless that feature is deployed separately.

Use only dist as public content. Keep vercel.json in the deployment project root. On other hosts apply equivalent response headers and routing. Test Google sign-in and Razorpay Standard Checkout in staging with the actual domain and security headers. Do not enable inline script execution to resolve a blocked third-party request.

Deploy with the matching backend. Sign in again after deployment. Requests that change state now require the custom header added by src/api/http.ts. The frontend stores access tokens in memory. Refresh cookies are issued by the API. Razorpay Checkout receives only a public key ID. Keep private credentials on the server.

Run `python3 security/check_history.py` in a full Git clone. Read SECURITY.md for incident response, known limitations and rollout steps.

## Order alerts

The matching backend must serve authenticated GET requests at /api/v1/customer/order-notifications and /api/v1/admin/order-notifications. A visible tab checks every 15 seconds during normal operation and refreshes on return. These are in-app alerts. A closed browser does not receive push notifications. On first load, older outcomes appear in the bell without replaying old toasts.

## Optional local balance viewer

Stop the regular local dev server before running `npm run dev -- --mode live-wallet`. This uses the same port. Sign in on the deployed site and visit https://nahealth.in/?localView=1 in the same browser. Open Wallet and confirm the matching code only with your own local viewer. This mode only displays balances.

## Pre-release checks for nahealth.in

Use the project root containing package.json for Vercel. Use npm ci, build with npm run build and publish dist. Keep the previous deployment available for rollback. This source archive contains no server secrets or private .env files.

1. Confirm the selected Google Web client matches the Spring Boot audience. In Google Cloud, authorize https://nahealth.in and add https://www.nahealth.in only if it also serves the app. Test sign-in on the intended origin with a test account. In the browser network panel, verify POST /api/v1/auth/google succeeds. Never share the request body or cookie values.
2. Reload the page and check that the correct account is restored. Confirm sign-out followed by reload stays signed out. Repeat with admin password and MFA. An expired refresh session should return to sign-in. A rejected admin write must be reviewed before submitting again.
3. Check My orders, wallet and the matching admin order in staging. With live dispatch disabled and test funds only, confirm a completed order shows one toast and one bell entry. Opening the entry should load the matching order. Reload and check it stays read.
4. Verify the provider catalogue, WhatsApp enquiry links and mobile layout before enabling any real provider traffic. Use a separate test environment for payment and webhook checks. Do not submit another payment while verification is pending.

The bundled SECURITY.md is the earlier project audit. Recheck deployment settings and dependency advisories for each release.
