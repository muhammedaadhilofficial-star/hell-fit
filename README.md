# Store

An editorial storefront for a small catalogue: home page with hero, new
arrivals, categories, a lookbook section and bestsellers; a shop page with
category and price filters and sorting; product pages with options, quantity
and an accordion; a slide-out bag with free-shipping progress; and a demo
checkout with an order confirmation. The bag persists in the browser.

## Run it

```sh
bun install
bun run dev        # http://localhost:5173
bun run build      # dist/client (assets) + dist/store/index.js (Worker)
```

## Make it yours

- `src/data/products.ts` is the catalogue: products, categories, prices and
  copy. Images live in `public/images`.
- `src/app/pages/*` are the screens; `src/app/components/*` the pieces
  (nav, bag drawer, product card, footer, primitives).
- `src/styles.css` holds the tokens: cream canvas, ink text, a single
  terracotta accent, Instrument Serif for display type and Inter for the rest.
  Everything rounded is a squircle via `corner-shape`; true circles use `.round`.
- `src/worker/index.ts` handles `/api/orders` and `/api/newsletter`. With no
  Firebase configured the checkout is a demo: swap the order handler for a
  Stripe Checkout session (keep the secret in Sites → Secrets) or save orders
  to D1.

## Admin assistant (ChatGPT)

Tap the Hell Fit logo ten times on the storefront, enter the admin passcode, and
open the Assistant tab. The Worker posts to the OpenAI chat completions API with
`OPENAI_API_KEY`; the key never reaches the browser, and every request is counted
against a daily cap in D1 before it is sent.

| Variable | Purpose | Default |
| --- | --- | --- |
| `OPENAI_API_KEY` | ChatGPT / OpenAI API key | required |
| `OPENAI_MODEL` | Chat model (needs vision for screenshots) | `gpt-4o-mini` |
| `OPENAI_BASE_URL` | API base, any OpenAI-compatible endpoint | `https://api.openai.com/v1` |
| `ADMIN_KEY_HASH` | SHA-256 hex of your admin passcode | shipped dev hash |
| `AI_DAILY_LIMIT` | Assistant requests per day | `25` |
| `AI_PAUSED` | `1` stops the assistant entirely | off |

Locally these live in an untracked `.env` (see `.env.example`); on a deployed
site they belong in Settings → Project settings → Secrets.

## Customer accounts, orders and photos (Firebase)

Firebase adds the customer side only: email and password accounts, the order
history under **Account**, and product photo uploads from the admin panel. Site
content and the assistant stay on the Worker and D1, so the two backends do not
overlap.

When the `VITE_FIREBASE_*` values are missing, nothing Firebase-related loads:
the account page explains that accounts are off, checkout keeps its demo
receipt, and the upload button is hidden.

1. Make a project in the [Firebase console](https://console.firebase.google.com)
   and add a **Web app**. Copy its config into `.env` (or Sites → Secrets, using
   the same names as `.env.example`).
2. **Authentication → Sign-in method**: turn on **Email/Password**. No other
   provider is needed.
3. **Firestore Database**: create the database. **Storage**: create the bucket.
4. Put the owner's Firebase account email in `firebase/firestore.rules` and
   `firebase/storage.rules` where they say `owner@example.com`. That account is
   the only one that can read every order and write product photos.
5. Deploy the rules once: `cd firebase && npx firebase-tools deploy --only
   firestore:rules,storage`. The CLI asks you to sign in with a browser.

Orders are documents in `orders/{id}` with `uid`, `email`, `lines` (price
snapshots), `subtotal`, `shipping`, `total`, `currency`, `status`, `reference`,
`itemCount` and `createdAt`. Customers can create one for themselves and read
their own; nobody can update or delete them. A customer must be signed in to
place an order. No payment is taken yet.

Photos go to `products/` in Storage, are public to read, and are limited to
5 MB images written by the owner account.

## Android app (APK)

The app is a small native shell around the live shop (`android/`). It loads
`https://hell-fit-vgplld.freebuff.site/`, keeps the store inside the app, sends
other links to the phone browser and shows an offline screen when the network
is down. Because it loads the live site, catalogue changes do not need a new
APK.

- Page with the download: `/app` (link in the top nav and the footer).
- File served by the site: `public/downloads/hell-fit.apk`, copied from the
  release build.
- Play Store: not used. The APK is a direct download, so Android asks the
downloader for permission to install apps.

Build a new APK after changing `android/`:

```sh
cd android
./gradlew assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../public/downloads/hell-fit.apk
```

Release signing uses `android/keystore.properties` and `android/hell-fit-release.jks`.
Both are git-ignored. Keep them: Android refuses an update signed with a
different key. Bump `versionCode` and `versionName` in `android/app/build.gradle`
for each store release.

GitHub Actions (`.github/workflows/android.yml`) builds a debug APK on every
push to `main` and uploads it as a workflow artifact.

## Deploy with Freebuff Sites

`deploy.json` points at the build output. After `bun run build`, deploy with
the `sites_deploy` tool from this directory.

- Production: https://hell-fit-vgplld.freebuff.site
- Preview: https://hell-fit-vgplld-preview.freebuff.site

The site has a D1 database bound as `DB` in both environments, for site content
and assistant usage counts.
