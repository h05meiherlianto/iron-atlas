# Iron Atlas submission pack

Hevy Labs Hackathon, Best Data Visualization. Prepared 23 Dec 2026.

- Live app: https://iron-atlas-blond.vercel.app
- Repository: https://github.com/h05meiherlianto/iron-atlas
- OAuth app: Iron Atlas (Hevy Developer Portal, status Development)
- Scopes, read only: read-workout, read-exercise, read-body-measurement
- Redirect URI: https://iron-atlas-blond.vercel.app/oauth/callback

## Rules that shape the submission (read 23 Dec 2026)

Source: https://www.hevyapp.com/labs/rules/

- Deadline: 16 Jan 2027 23:59 PST (UTC-8), which is 17 Jan 2027 14:59 WIB.
- One main award category per project: Best Data Visualization (€1,000,
  runner-up €500). Community Choice (€1,500) and Staff Favorite (€2,500) are
  automatic for eligible completed entries.
- Submit through the official Typeform
  (https://form.typeform.com/to/CEbSAyiA) after applying for any required
  integration review in the Developer Portal.
- The form asks for project information, the Hevy integration, the main
  category, a working link or installation instructions, testing
  instructions, supporting materials, and any required privacy or technical
  information.
- Judges must be able to test with their own Hevy accounts. The integration
  can initially connect up to 10 Hevy accounts.
- Never include private API keys, OAuth secrets, access tokens, or user
  credentials in the submission.
- Projects are judged as submitted. Features added after submission do not
  count for the judged awards, so submit only when the build is final.
- Community Choice counts connected Hevy accounts at 19 Jan 2027 23:59 PST.
  No fake or duplicate accounts, purchased connections, or automated
  activity.
- Hevy user data must not be used to train AI models or sold. AI-assisted
  development tools are explicitly allowed.
- Winners are announced 20 Jan 2027 and paid by international bank transfer
  after eligibility, tax, and banking checks.

## Test evidence (23 Dec 2026)

- Unit tests: `npm test` passes 3/3 (demo atlas generation, warmup and
  empty-history handling, secondary-muscle half credit).
- Live `GET /` returns 200 and renders the landing page with labeled
  synthetic demo data.
- Live `GET /api/status` returns `{"oauthConfigured":true,...}`.
- Live `GET /api/demo` returns the demo atlas: 46 workouts, 549 working
  sets, 321,444 kg total volume, 17 muscle groups.
- Live `GET /api/atlas` without a session returns 401 `not_connected`.
- Live `GET /auth/hevy` redirects to `https://hevy.com/oauth/authorize`
  with the registered redirect URI and a random state.
- Webhook endpoint rejects a bad signature with 401.
- Full OAuth flow verified end to end on 23 Dec 2026: consent on Hevy,
  callback, connected state as the developer account (empty history shown
  honestly, not demo data).

## Screenshots

- `screenshots/01-landing-demo-desktop.png` full page, desktop, demo data
- `screenshots/02-landing-demo-mobile.png` full page, mobile, demo data
- `screenshots/03-hero-desktop.png` hero view, desktop

Demo data is synthetic and labeled as such in the app and in every
screenshot. Screenshots were rendered from the same build that is deployed.

## Draft form answers

Project name: Iron Atlas

Category: Best Data Visualization

Working link: https://iron-atlas-blond.vercel.app

What it does: Iron Atlas reads your Hevy workouts, exercise templates, and
body measurements through OAuth, then draws your muscle-balance map. A front
and back body map is colored by working sets per muscle group, with the
primary muscle at full credit, secondary muscles at half credit, and warmup
sets excluded. It shows Push, Pull, Legs, and Core balance, least trained
and never trained muscle groups, a 12-week volume trend, last-28-days
change, body weight trend, strongest lifts by estimated one-rep max, and a
downloadable monthly share card.

Why it helps: Hevy shows what you logged. Iron Atlas shows what your
training is actually building, including the muscles your program quietly
neglects, so the next training block can fix the imbalance instead of
repeating it.

Integration: OAuth app in the Hevy Developer Portal with read-only scopes
(read-workout, read-exercise, read-body-measurement). The app never writes
to the Hevy account. Tokens are kept server-side in an encrypted HttpOnly
cookie and never reach page JavaScript. Refresh tokens rotate on use.

Testing instructions for judges: Open the working link. The landing page
shows clearly labeled synthetic demo data so the full visualization is
visible immediately. Click Connect Hevy, sign in with your own Hevy
account, and allow access. You return to Iron Atlas connected, and the map
is rebuilt from your real workouts, templates, and body measurements. An
account with no logged workouts sees an honest empty state. Disconnect is
available on the page.

Privacy: Iron Atlas reads Hevy data only to draw the map in the user's own
browser session. It does not sell data, does not train models on user data,
and stores no workout history on the server.

## Entrant approvals (23 Dec 2026)

- The entrant approved submitting, confirmed age 18 or older, and said they
  heard about Hevy Labs from X.
- Contact email for the form: h05mei.herlianto@gmail.com
- Submitted 23 Dec 2026 11:43 WIB via the official Typeform (30 questions;
  3 screenshots uploaded, privacy policy https://iron-atlas-blond.vercel.app/privacy.html,
  heard about Hevy Labs from X). Confirmation shown: "Thanks for building
  with us! Judging runs December 16, 2026 to January 20, 2027, and winners
  will be announced January 20."
- Integration review submitted 23 Dec 2026; portal status "In review",
  Hevy says allow 5-7 days, decision by email from developers@hevyapp.com.
  Up to 10 Hevy accounts can connect for testing meanwhile (1 connected).

## Still to do before submitting

- Apply for integration review in the Developer Portal if required, so
  judges beyond the first 10 accounts can connect.
- Record a short demo video (script to be prepared).
- Walk the Typeform once to confirm every mandatory field, without
  submitting, then fill it from the draft answers above.
- Submit only when the build is final, before 17 Jan 2027 14:59 WIB.
