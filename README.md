# Split the G

Count your pints, score how well you split the G, and see who is top of the group.

- **Log a pint** with a photo: line up the G, drag the line to where the black starts, get a score out of 100. Or just count it.
- **Tag it** with the pub and who you were with.
- **Leaderboard** by pints, average split or pubs, for this month or all time.
- **Map** of every pub, with the best split there.
- **Groups** are private. Friends join with a link, a name and a PIN.

## Put it online with Vercel

1. In Vercel, choose **Add New > Project** and import this repository. Keep the default settings and deploy.
2. Open the project's **Storage** tab, create a **Neon Postgres** database and connect it to the project. This sets `DATABASE_URL`.
3. Redeploy. The tables are created on the first visit.

## Run it on your computer

```
npm install
npm run dev
```

Open http://localhost:3000. Without a `DATABASE_URL`, the app keeps its data in a local `.data` folder.

Run the tests with `npm run build` and then `npm test`.

## How the score works

The G fills a fixed box in the photo, so its middle is always halfway down. The score starts at 100 and drops 3 points for every 1% of the photo's height between the beer line and that middle. See `lib/score.js`.

## Credits

Map data and pub names © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Pub search by [Photon](https://photon.komoot.io).

A fan project, not connected with Guinness or Diageo.
