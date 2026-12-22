# Iron Atlas

A muscle-balance map built from your Hevy training history, created for the
Hevy Labs Hackathon (Best Data Visualization).

Iron Atlas connects to a Hevy account through OAuth and reads workouts,
exercise templates, and body measurements. It shows:

- A front/back muscle map colored by working sets per muscle group
  (primary muscle full credit, secondary half credit, warmup sets excluded)
- Push / Pull / Legs / Core balance
- Least trained and never trained muscle groups
- 12-week volume trend and last-28-days change
- Body weight trend from Hevy body measurements
- Strongest lifts by estimated one-rep max
- A downloadable share card

## Run locally

```bash
npm test
npm start
```

Without OAuth credentials the app serves clearly labeled synthetic demo data.

## Configure OAuth

Create an OAuth app in the Hevy Developer Portal with scopes
`read-workout`, `read-exercise`, and `read-body-measurement`, and register
the redirect URI `<BASE_URL>/oauth/callback`. Then set:

```bash
HEVY_CLIENT_ID=...
HEVY_CLIENT_SECRET=...
BASE_URL=https://your-domain.example
PORT=3000
npm start
```

The client secret stays on the server. Access and refresh tokens are kept in
server memory only and never sent to the browser.

## Privacy

Iron Atlas only reads Hevy data. It does not write to user accounts, sell
data, or use user data to train models. Muscle intensity is an estimate from
logged sets, not a direct measurement.
