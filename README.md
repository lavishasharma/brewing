# brewing

Journal a café walk, a pub crawl or a food marathon as one line across New Delhi. Share it, borrow someone else's, or have a day planned for you.

**Try it: [brewing-delhi.vercel.app](https://brewing-delhi.vercel.app)**

![A planned day: six stops around Connaught Place with a map, times, and the checks it passed](docs/images/plan.png)

## What you can do

- **Log a day.** Add stops in order, with times, photos, what you had and what it cost. Cafés, restaurants, pubs and festival stalls all fit on the same trail. It stays private until you share it.
- **Have a day planned.** Say what you want in which order, your budget, your mood and how far you will walk. Every plan is checked for opening hours, distance and money before you see it.
- **Borrow a trail.** Copy someone's route and change it. Their notes stay theirs.
- **Follow the festivals.** An event lists its stalls, plus the cafés and pubs within walking distance for before and after. While it is on, its stalls turn up in search like any other place.
- **Claim your listing.** Café and stall owners can add their place or claim one that is already there. Once an admin approves, they publish official hours and a message. They cannot touch visitors' notes or ratings.
- **Skip the typing.** Take a photo of a menu or a bill and tick what you had.

There is no sign-up. The first thing you save opens a guest account that lives in your browser.

## Run it

You need Node 24 or newer. No Docker, accounts or keys.

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>. The first start creates a local database with 910 real places and some sample trails.

Planning works without AI. To let Claude plan and read menus, at an estimated 4 to 11 US cents per plan:

```bash
cp .env.example .env.local   # then set AI_FEATURES=on in it
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

## How a day gets planned

Language models are good at moods. They are bad at walking times and opening hours, and they invent places. So the model chooses, and code checks.

```mermaid
flowchart TD
  A["What you want, in order, with a mood"] --> B["Shortlist: up to 40 real places that open that day"]
  B --> C{"Can any plan work?<br/>Beam search, no AI"}
  C -- no --> D["Offer changes that would work:<br/>raise the budget, walk a little further"]
  C -- yes --> E["Claude picks from the shortlist<br/>and writes the reasons"]
  E --> F{"Code checks order, hours,<br/>walks and budget"}
  F -- passes --> G["Show the plan"]
  F -- "breaks a rule" --> H{"First time?"}
  H -- "yes: say exactly what is wrong" --> E
  H -- no --> I["Show the beam search's plan, and say so"]
```

An invented place or a closed kitchen cannot reach the page, whichever model runs. Days that cannot work never cost anything, and the same request is not paid for twice in a day.

### How well it works

`npm run eval` grades a planner on 33 fixed days in New Delhi, from "Korean for lunch" to a visitor who tries to talk the model out of its rules. All grading is plain code.

| | Built-in planner |
| --- | --- |
| Follows every rule | 30 of 30 days |
| Turns down impossible days | 3 of 3 |
| Fits the mood, meals at mealtimes | 55 of 61 checks |
| Right kind of place was on the shortlist | 61 of 61 |

The built-in planner matches words, so "that Taiwanese drink with the chewy pearls" does not lead it to bubble tea. That gap is what Claude is there for. `npm run eval -- --planner claude` prints what a run would cost, and `--yes` runs it. The day-by-day results are in [eval/RESULTS.md](eval/RESULTS.md).

## How it is built

```mermaid
flowchart LR
  B["Browser<br/>React 19, Tailwind, MapLibre"]
  subgraph N["Next.js 16"]
    S["Server components<br/>static shell, streamed data"]
    A["Server actions and routes"]
    P["Planner"]
  end
  D[("Postgres and PostGIS<br/>row-level security")]
  C["Claude API"]
  M["OpenFreeMap tiles"]
  B --> S --> D
  B --> A --> D
  A --> P --> D
  P --> C
  A -- "menu photos" --> C
  B --> M
```

| Folder | What is in it |
| --- | --- |
| `src/app` | Pages and routes |
| `src/components` | The interface, including the stained glass and the maps |
| `src/lib/planner` | Shortlist, beam search, prompt, checks |
| `src/lib/queries`, `src/lib/actions` | Reading and changing data |
| `db` | Migrations, access rules, places and samples |
| `eval` | Scenarios, graders and results |

The choices behind it, with their downsides:

1. [One table for places and festival stalls](docs/decisions/0001-one-table-for-places-and-stalls.md)
2. [Access rules live in the database](docs/decisions/0002-access-rules-in-the-database.md)
3. [The model chooses, code checks](docs/decisions/0003-the-model-chooses-and-code-checks.md)
4. [Photos are stored in Postgres](docs/decisions/0004-photos-in-postgres.md)

## Tests

| Command | What it covers |
| --- | --- |
| `npm test` | Planner rules, including 300 random days that must never break one. Opening hours. Access rules, tested with queries that forget their conditions. AI caps under simultaneous requests. |
| `npm run test:e2e` | The production build in a real browser: logging, planning, claiming, deleting an account, accessibility in light and dark mode, small phones. Run `npm run build` first. |
| `npm run eval` | The planner evaluation above |

A stand-in for the Claude API answers during tests, so they need no key and cost nothing. [CI](.github/workflows/ci.yml) runs all of it, and repeats the database tests on a real PostGIS server.

## Put it online

The live site runs on the free plans of Vercel and Supabase. To put up a copy of your own, use the [Vercel CLI](https://vercel.com/docs/cli):

```bash
vercel login
vercel project create my-brewing
vercel link --yes --project my-brewing
vercel integration accept-terms supabase
vercel integration add supabase --billing-plan free --meta region=bom1 --environment production --no-env-pull
vercel env add SESSION_SECRET --environment production   # at least 32 random characters
vercel env add CRON_SECRET --environment production      # at least 16
vercel deploy --prod
```

`bom1` is Mumbai, where the site itself runs too. Every deployment first brings the database up to date, and the first one adds the places and sample trails. The optional settings are described in [.env.example](.env.example).

Once a day Vercel calls [`/api/upkeep`](src/app/api/upkeep/route.ts). It keeps a sample festival running, and it stops Supabase from pausing the free database after a week without visitors.

With AI on, the site stops at 20 AI plans and 20 menu photos a day in total, and 5 of each per person. Set a monthly limit in the Claude Console as well. `/admin` shows calls, tokens and cost.

## Data and credits

- Places come from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, under the Open Database License. That includes `db/seed/places.json`. `npm run data:fetch` downloads them again.
- Only 80 of the 910 places have published hours. For the rest the planner assumes typical ones and says so.
- Walking times are estimates: the straight line plus 30%, at an easy pace.
- People, festivals, stalls and trails marked "Sample" are made up.
- Maps by [OpenFreeMap](https://openfreemap.org) and [MapLibre](https://maplibre.org). The heading typeface is Texturina, and the share pictures use Bricolage Grotesque, both under the SIL Open Font License.

## Future work

- Search by mood with embeddings, so the shortlist understands more than words
- Signing in with GitHub, so a journal follows you to another device
- Logging without a connection, for basements and crowded festivals
- Real walking routes instead of estimates
- "People who liked this trail", once there are enough people
- Checking owners by phone or document, and visit numbers for them
- Letting organisers import their stalls from a spreadsheet
- Moderation of photos and notes
