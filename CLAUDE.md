# Working in this repo

Notes for Claude Code (and for anyone else picking this up). The README explains
what the app *is* — this file is about how to change it without breaking it.

---

## The one-paragraph version

A static React + Vite app for tracking house chores. Everything lives in the
browser's `localStorage` and the app works fully offline; devices that opt in
also sync through Supabase. There are still **no accounts** — a household is an
unguessable id plus a key, shared by link. NFC stickers around the house hold
URLs like `https://homemaintenance.app/#kitchen`; tapping one opens that room's
task list, you tap **Log**, done. Deployed on Vercel from `main`.

---

## Design rules — please don't quietly break these

These are product decisions, not oversights. If a change would violate one, say
so and ask rather than "improving" it:

1. **No notifications. None.** No push, no browser notifications, no alarms in
   the calendar export (the `.ics` has no `VALARM` on purpose). The app never
   initiates contact. The user logs things when they do them.
2. **Never guilt-trip.** A task that isn't due today reads "resting," not
   "late." An area with nothing due shows **100%**, not 0%. There is no "you
   missed 4 tasks" anywhere and there shouldn't be.
   The credits scene has exactly **two** states — lively and quiet — and quiet
   means dimmer light and a sleeping cat, nothing more. Decay, damage, dying
   plants and "out of commission" were considered and deliberately rejected:
   one log flips the scene straight back, and nothing you own is ever taken
   away or degraded.
   **Overdue is amber, never red.** `--alert-*` is for things that take
   something away from you — stopping sharing, removing a room. A chore that
   has been sitting a while gets `--attention-*`. The app has no failure state,
   so nothing in it should be the colour of a fire alarm.
   **Start fresh** exists for when the list has built up anyway: it draws a line
   and stops old chores being called late. It logs nothing, deletes nothing, and
   moves neither the streak nor the credit balance — see below.
3. **Streaks are generous.** The streak anchors to today *or yesterday*, so
   logging at 12:30am doesn't break it. Nothing can make a streak count down.
   Days the household is **away** are stepped over: they don't add to the streak
   — you didn't do a chore — but they can't break it either. A week away must
   never cost somebody three months.
4. **One tap to log.** Tapping a tag and tapping Log is the whole ritual. Any
   feature that adds a step to that path needs a very good reason.
5. **Points are encouragement, never a target.** Hitting the weekly goal is not
   the point; the copy says so, and it should keep saying so. Credits are the
   same rule with a shop attached: they buy **decoration only**. Nothing the app
   already does may end up behind a purchase, and no purchase may ever change
   what's due, what's worth what, or what the history says.
6. **The user's data is theirs.** It stays in their browser unless they turn on
   sharing, and even then it goes only to their own Supabase project. Don't add
   analytics, telemetry, or third-party scripts.
   The **one** exception is the town typed into the Today screen, which is sent
   to Open-Meteo for a forecast — opt-in, never until the user fills it in, and
   said out loud in the form itself. Nothing from open-meteo.com *runs* in the
   page: it is a plain `fetch`, not a script tag, so the rule above still holds
   as written. Anything new that would send something off the device gets the
   same treatment or doesn't ship.
7. **Local-first, always.** Tapping Log writes to this device and returns
   immediately; syncing happens afterwards. Nothing in the logging path may
   wait on the network — see the offline rule below.

---

## Ids are permanent — the most important rule in the codebase

Every area and task has an `id`. **Ids are load-bearing in two ways:**

- The NFC tags physically stuck to walls point at area ids (`#bathroom-1`).
  Changing one silently breaks a sticker that someone has to peel off and rewrite.
- Completion history is filed under task ids. Changing one orphans that history
  and resets the streak.

So: **display names are overrides, ids never move.** Renaming happens in
`src/lib/names.js` as a separate layer keyed by id. When you add anything
user-editable, follow that pattern rather than mutating the underlying id.

When a room or task is removed, its history is deliberately *kept* — see
`src/lib/custom.js`, which hides built-in rooms rather than deleting them.

**Editing a task follows the same rule.** Points, schedule and whether it can be
logged more than once live in `custom.taskSettings`, keyed by task id and merged
on top in `composeAreas()` (`src/lib/compose.js`). A built-in task and one you
invented are edited through the same map, so they behave identically — and
nothing about editing can move an id.

---

## Layout

```
src/
├── config/
│   ├── areas.js     The default home: 8 rooms, 19 tasks. Edit this to change
│   │                what a NEW browser sees. Users override it at runtime.
│   ├── themes.js    Theme definitions + every user-facing string per theme
│   ├── catalog.js   The shop: every item credits can buy, named per theme
│   ├── forecast.js  The two Open-Meteo endpoints (no key, no env var)
│   ├── wifi.js      The guest network, and the quiz in front of it
│   ├── notes.js     The kind word on the dashboard, one list per theme
│   ├── dump.js      The Daily Dump's categories and the paper's name
│   └── icons.js     Icons offerable in the room picker
├── lib/             Pure functions, no React. Test these in tests/logic.mjs.
│   ├── date.js      Week math (Monday-first), DST-safe day differences
│   ├── schedule.js  THE CORE: turns a schedule + history into a status
│   ├── stats.js     Streaks, points, progress, heatmap data
│   ├── storage.js   localStorage read/write + entry normalisation
│   ├── names.js     Display-name overrides
│   ├── custom.js    User-added rooms/tasks, hidden built-ins, task overrides
│   ├── compose.js   Built-ins + your rooms + your overrides, merged into one list
│   ├── people.js    Household, who's logging
│   ├── turns.js     Whose job a chore is, and whose turn it is next
│   ├── away.js      Trips: the days nothing is due and the streak carries over
│   ├── reset.js     Starting over: what it clears and what it keeps
│   ├── importTasks.js  Reading a pasted list into rooms and tasks
│   ├── credits.js   Credits earned/spent, and how lively the scene is
│   ├── estate.js    What each person has bought, keyed by person id
│   ├── places.js    Your town and your work address
│   ├── forecast.js  Today's weather, cached so it works with no signal
│   ├── maps.js      The directions deep link — no API, no key
│   ├── wifi.js      Marking the quiz, and the retyping step
│   ├── notes.js     Which note you get today, and whether you get one
│   ├── daily.js     Today's free-text list. Earns nothing, syncs nowhere.
│   ├── dump.js      Thoughts, editions, publishing. Drafts never leave.
│   ├── yasmine.js   The private notes. Never synced, never published.
│   ├── paper.js     Her link, her offline copy, and the share sheet
│   ├── priority.js  The transparent score. Reads status, never recomputes it.
│   ├── backup.js    Export/import JSON
│   └── calendar.js  .ics builder
├── state/           React context providers (Names, Areas, People, Estate, Away)
├── theme/           ThemeProvider
├── components/      All UI
│   │                Screens: Dashboard, AreaView, TodayScreen, EstateScreen,
│   │                SettingsScreen — switched by a flag in App.jsx, never a
│   │                URL hash (hashes are NFC area ids)
│   └── scenes/      The credits scene, one per look, sharing parts.jsx
└── index.css        Every color in the app, as CSS variables per theme
```

**Where things live, in one line each:**

- Changing what a chore *is* → `src/config/areas.js`
- Changing when it's due → `src/lib/schedule.js`
- Changing how it looks → `src/index.css` (tokens) or the component
- Changing wording → `src/config/themes.js` (`copy` object, per theme)
- Changing what credits buy → `src/config/catalog.js`
- Changing what "away" suppresses → `applyGrace()` in `src/lib/schedule.js`
- Changing whose job a chore is → it's an override too; see `turns.js`
- Changing what a task is worth → it's an override; see `taskSettings` below
- Changing the weather source → `src/config/forecast.js`, and read the rule below first

---

## Conventions that matter

**Colors are never hardcoded in components.** Everything reads a CSS variable
(`var(--ink)`, `var(--surface)`, `var(--area)`). This is what makes themes work.
If you write `text-slate-900` or `bg-white` in a component, the Starship theme
breaks. Area colors come from `areaStyle()`, which sets `--surface`/`--line`
inline so `.panel` tints itself.

**Adding a theme = 3 edits** (color block in `index.css`, entry in `themes.js`,
palette variant in `areas.js`). No component changes. Keep it that way. A theme
also names its credits scene through `progression.sceneKind`; reusing an existing
one costs nothing, and a new one is a component in `src/components/scenes/` plus
a `labels` entry per item in `catalog.js`.

**Scenes are inline SVG, never image files.** Two reasons, and the second is the
load-bearing one. (The **home-screen icons in `public/` are the one exception**,
and not really an exception: see the note under Deployment. Nothing else in the
app is a raster file, and nothing else should become one.)

1. The service worker precaches the shell, and anything that waits on a download
   breaks the tap that matters most. `SpaceBackdrop.jsx` is the precedent.
2. **The art is parameterized.** The finish slot recolours the vessel at
   runtime, mood dims the whole scene, and companions rescale the same shape.
   Pre-rendered images would have to bake every combination — 6 vessels × 5
   finishes × 2 moods × 3 themes is 180 files for the main character alone, and
   that number goes up every time the shop does. The three scene files are ~50KB
   of code and cover all of it. Whenever "should this be an image?" comes up
   again, that's the answer.

**Draw with `scenes/parts.jsx`, not from scratch.** `Solid`, `Blob` and `Ground`
give a shape its outline, its top light and its contact shadow. Three rules
learned the hard way:

- **Outline with `shade(fill)`, never black.** A black outline turns everything
  into clip-art, and it can't follow a colour the user picked from the shop.
- **Everything resting on a surface casts a `Ground` shadow.** Nothing did in
  the first pass, and that alone made the whole scene look pasted on.
- **Never hardcode a colour in a vessel.** It has to come from the equipped
  finish or the shop's recolouring silently stops working.

- **A shape that curls has to be built from a centreline.** Two hand-matched
  curves make a wedge, and a wedge reads as a spine however you bend the ends —
  the drifter's arms were a sea urchin until `ribbon()` in `Ship.jsx` offset a
  line that actually bends. Same for anything sitting on a curved edge: walk the
  ellipse and step out along its normal, the way the flytrap's teeth do, or it
  lands nowhere near the rim as soon as the shape is rotated.

**Detail scales with price.** The 50-credit succulent is a plain rosette; the
320-credit orchid has five blooms, a bud, aerial roots and strap leaves. If the
top of a slot doesn't look more expensive than the bottom, the slot is broken.

Flat colour at low opacity over a dark background goes muddy — use a gradient
that actually fades to zero for any glow.

**User-facing strings live in the theme's `copy` object**, so a theme can rename
"areas" to "decks". Don't hardcode a label a theme might want to change.

**Storage is versioned and forgiving.** Completions are `{at, by}` entries but
plain timestamps (the v1 shape) are upgraded on read. Every loader validates and
falls back to empty rather than throwing — a corrupt key should never white-screen
the app. Keep that property.

**Mobile first, genuinely.** Target is an iPhone held one-handed in a laundry
room. Tap targets ≥ 44px, inputs at 16px font (smaller makes iOS zoom the page),
and no horizontal overflow — the tests assert that last one.

**Mobile first is not mobile only.** Two things that only a keyboard or a
screen reader ever sees, both of which were broken and are now asserted in
`tests/a11y.mjs`:

- **`Sheet.jsx` is the only modal, so it is the only place modality is
  implemented.** `aria-modal="true"` is a promise the browser does not keep for
  you. All twelve sheets go through that one component, which moves focus in on
  open, traps Tab and Shift+Tab, and hands focus back to the trigger on close.
  Before that, opening a sheet left focus on the button behind it and twenty
  presses of Tab walked the page underneath without once entering the dialog.
  The backdrop is a `div`, deliberately: as a `<button aria-label="Close">` it
  was a full-screen tab stop ahead of the dialog and a second "Close" for a
  screen reader to announce.
- **Focus rings use `:focus-visible`, never `:focus`.** `:focus` paints a ring
  after every thumb tap, which reads as broken on the device this app is for.
  The ring is `var(--accent)` with `outline-offset: 2px`, so it sits *outside*
  the control — which is what keeps it visible on a primary button, whose fill
  is that same `--accent`.

---

## Testing

```bash
npm run check              # everything: 1243 checks
npm run check -- logic     # just the fast pure-logic suite (no browser)
```

`tests/logic.mjs` needs nothing but Node. The browser suites drive real Chromium
through `playwright-core` — no browser is downloaded at install time; the harness
finds Chrome on your machine, or you point `CHROME_PATH` at one.

**Run `npm run check` before pushing.** `.github/workflows/check.yml` runs the
same command on every push and pull request, but finding out locally is faster
than finding out from a red tick. If you change scheduling logic, the logic suite is the one that
catches you: it asserts things like "only one bathroom is deep-clean-active in a
given week" and "a Monday scoop doesn't count for Wednesday."

Testing against the deployed site:
```bash
TEST_URL=https://homemaintenance.app npm run check
```

---

## Deployment

- **Vercel, auto-deploys from `main`.** Framework preset Vite, output `dist/`.
  No environment variables today — if something asks for one, be suspicious.
- **The build emits a service worker** (`dist/sw.js`) that precaches the app.
  A new deploy is picked up on the next load: `index.html` is fetched
  network-first, hashed assets are cache-first, old caches are cleaned up.
- **The home-screen icons are generated, not hand-made.** `node
  scripts/make-icons.mjs` rasterises one glyph into `public/`. They are the only
  image files in the app, and they have to be: **iOS ignores the web manifest
  for Add to Home Screen and will not take an SVG**, so without
  `apple-touch-icon.png` and the `<link>` in `index.html` it puts a *screenshot
  of the page* on the home screen — on the app whose whole pitch is "add it to
  your home screen and tap the stickers". `any` and `maskable` are separate
  manifest entries on purpose: one entry marked `"any maskable"` tells a
  launcher it may crop, and the art it pointed at had rounded corners, so
  Android cropped the corners off a shape that already had them. Maskable art is
  full-bleed with the glyph inside the middle 80%. `png` is in the service
  worker's `globPatterns` so they survive offline.
- **Domain:** `homemaintenance.app` (registered at Porkbun, DNS pointed at
  Vercel). `.app` is HSTS-preloaded, so **every NFC tag URL must be `https://`**.
- **Don't write NFC tags against a `*.vercel.app` URL.** Those generated URLs sit
  behind Vercel's deployment protection and can hit a login wall from a phone.
  The in-app tag setup screen warns about this.

---

## Workflow

- **Develop on a branch, open a pull request** — don't push to `main`.
- **Keep adding to the open PR** until it's merged; don't open a second one
  alongside it.
- **After a merge, start fresh.** Restart the branch from the new `main`
  (`git fetch origin main && git checkout -B <branch> origin/main`) rather than
  stacking onto merged history.
- Commit messages: explain *why*, not just what. Note anything that was verified
  and anything that wasn't.

---

## Whose job is it

A chore belongs to one person, rotates round the household, or belongs to
nobody — which is what every chore was before this existed and what most of them
should stay.

- **It's an override, not a store.** `assignee` is in `SETTABLE` in
  `src/lib/custom.js`, so it lives in `taskSettings` keyed by task id alongside
  points and schedule. Ids never move, and it syncs and backs up for free.
- **A rotation is derived, never stored.** `whoseTurn()` in `src/lib/turns.js`
  reads the `by` on the newest completion — the same field `creditsEarned()`
  reads. A stored pointer would be a second opinion, and it would drift the
  first time somebody logged from the other phone while offline.
- **It is a hint and never a lock.** Anyone can log anything in one tap whoever
  it belongs to, and `tests/assign.mjs` asserts exactly that. The moment
  assignment can stop a tap, design rule 4 is gone.
- **It never becomes a scolding.** The card says whose turn it is; nothing
  anywhere says somebody missed theirs. No new colour — certainly not
  `--alert-*`.
- **Somebody who has left isn't whose turn it is.** A task assigned to a removed
  person reads as unassigned rather than as a name nobody recognises, and a
  rotation whose last logger has gone starts again at the top.
- **"Mine" keeps what nobody has claimed.** An unassigned chore is everybody's
  to worry about, not nobody's, so it stays in the filtered list.

---

## Today

One screen, three blocks, and each one exists in the shape it does because of a
constraint rather than a preference.

- **The weather is Open-Meteo, over plain `fetch`.** Free, no API key, no
  signup, CORS-friendly, and it does the place lookup too — so one service and
  **no environment variable**, which is what DEPLOYMENT.md asks for. Its
  geocoder resolves towns and postcodes, not street addresses; the form says so
  rather than pretending otherwise.
- **The reading is cached and the fetch is allowed to fail.** `loadReading()`
  paints first, the refresh happens behind it, and with no signal you get this
  morning's numbers plus the time they were taken. When `navigator.onLine` is
  already false it doesn't even ask. Nothing on this screen may gate on the
  network — same rule as design rule 7, one screen over.
- **Travel time is a deep link, not an API.** Every routing service that knows
  about live traffic wants an account and a token. `src/lib/maps.js` builds a
  directions URL instead, and **deliberately omits the origin** so the maps app
  uses current location — more accurate than any address we could store, one
  less thing kept, and right whether you're leaving home or leaving work. The
  address is `encodeURIComponent`'d: an `&` or a `#` in a street address would
  otherwise cut the URL in half.
- **The free-text list earns nothing and is never late.** It never touches
  `log.completions`, so it cannot move points, the streak, or the credit
  balance — credits are derived from `task.points` over completions, and a note
  with no task has no business in that sum. It has no schedule, so nothing on
  screen shows its age.
- **The list is the one store that doesn't sync**, on purpose. Settings are
  last-write-wins, and the note on purchases below already concedes that two
  devices writing within seconds can cost one of them a write. Losing a purchase
  is a refunded credit; losing today's list is the whole feature. It rides in
  backups and stays put otherwise. If it ever has to be shared, model it the way
  completions are modelled.
- **The town and the work address are settings**, so they ride in the sync
  document, go in the backup, and are stamped with `touching()` like every other
  provider.
- **Six chores, then "show the other N".** Opening a fresh phone to thirteen
  cards is the wall this app exists to avoid. Nothing is hidden — it just isn't
  the first thing you see.

`tests/fake-forecast.mjs` stands in for Open-Meteo the way
`tests/fake-supabase.mjs` stands in for Supabase, so `npm run check` exercises
the real request shapes and never leaves the machine.

---

## Credits and the scene

Weekly points measure this week and reset on Monday. **Credits are the same
numbers with a different lifetime** — they accumulate forever and buy decoration
on the estate screen.

- **Credits are derived, never stored.** `creditsEarned()` sums `task.points`
  over the completions a person logged; `spent` is the only thing on disk. That
  means credits inherit sync and backup for free — completions already merge
  across phones and already travel in backup files, so there is no second ledger
  to keep in step. Don't add one.
- **They belong to a person, not a device.** Completions already carry `by`, so
  Eddie and Yasmine each build their own scene and it follows them to any phone.
  Entries logged before the household feature existed have no `by` and are
  credited to the **first person on the roster**, which makes a long solo history
  count as that person's rather than nobody's.
- **One catalogue, three shelves, one wallet.** The catalogue is shared and
  `labels` in `src/config/catalog.js` must still cover **all three** themes — the
  logic suite fails a half-added item, and the slot needs art in all three scene
  components. But **what you own is per look**: `estate[person].looks[themeId]`
  holds `owned`, `equipped` and `companions`. Buying the freighter used to hand
  you the Maine Coon, which made a price mean nothing.
  What stays at the person level is `spent` — one pot of credits, earned once
  from your chores, so dressing the ship is money not spent on the cats — and
  `boostUntil`, because a treat is a mood and should light whichever scene you
  open.
  **The old flat shape is migrated, not wiped.** `normalizeEstate()` grants a
  pre-existing `owned` list in all three looks: design rule 2 says nothing you
  own is ever taken away. Only what's bought from here on is per look.
- **Weather has to change the light**, not sit on top of it. Rain falling past a
  bright sun reads as a sun-shower, which is not what anybody bought — so the
  weather item drives the sky colour and the sunbeam as well as drawing itself.
- **Scatter by hashing the index, not by stepping a modulo.** `(i * 41) % 244`
  lands points in neat diagonal strings; the snow came out looking like beads on
  a wire. `scatter()` in each scene hashes instead, and is still deterministic.
- **Item ids are permanent**, for the same reason area and task ids are:
  ownership is recorded by id, so renaming one un-buys it for everybody.
- **Liveliness is computed, never stored.** `sceneMood()` reads `STATUS.OVERDUE`
  from the existing schedule logic. Don't invent a second definition of "behind"
  — the scene and the task list must not be able to disagree.
- **Removing a person leaves their estate in the map**, unreachable but intact,
  matching how a removed room keeps its history.

---

## The WiFi page

`#wifi` — the one hash that isn't a room. A sticker by the door takes a guest
to the network name, a nine-question quiz, and then the password.

- **It is answered before the welcome screen.** A guest opens it on *their own*
  phone, which has never seen this app; sending them to "set this device up"
  would miss the point entirely. `App.jsx` handles `WIFI_HASH` above the claim
  gate for exactly that reason.
- **It writes nothing.** No progress, no "you already did this" — quiz state is
  component state and a refresh starts over. Leaving somebody else's phone
  exactly as you found it is worth more than saving them a retype, and the
  suite asserts localStorage is untouched from first paint to password.
- **The password is in the bundle, and that is not a secret.** It has to be:
  the guest isn't in your household and has none of your localStorage, so
  `src/config/wifi.js` is the only route by which an answer can reach them.
  Anyone who opens the page source can read it, and no client-side gate can
  change that — the quiz is a bit of fun on the way to the password, not a lock
  on it. The file says so at the top. Don't put a real secret there.
- **Marking is forgiving about everything except being wrong.** Case, spacing
  and punctuation are stripped both sides, so "the Pacific Ocean" and "pacific"
  are one answer. Extra spellings go in `accept`.
- **The retyping step is built from the canonical answers**, not from what was
  typed, so two people who both got it right have the same thing to type.
  Paste is refused on the event *and* by `looksPasted()`, which catches
  autofill and a keyboard swapping in a whole word.
- **Nothing here scolds either.** A wrong answer says "have another look",
  there is no score, and the quiz uses `--attention-*` like everything else.

---

## The note on the dashboard

One kind line under the greeting, in the voice of whichever look you're in, and
a tap gets you another. `src/config/notes.js` holds the words, `src/lib/notes.js`
the picking and the preference, `DailyNote.jsx` the card.

- **It is not a notification, and the suite makes sure it cannot become one.**
  This is the closest the app has ever come to speaking first, so design rule 1
  is asserted against the shipped JavaScript rather than against behaviour:
  `tests/note.mjs` fetches every script the page loads, plus `sw.js`, and fails
  if the words `Notification`, `requestPermission`, `pushManager` or
  `showNotification` appear in any of them. "It didn't notify me during the
  test" is a much weaker claim than "it can't".
- **A note never reads the log.** Every one of them is true whether you logged
  twelve things today or nothing in a fortnight. A note that reacted to your
  history would sooner or later need an opinion about a bad week, and design
  rule 2 says the app doesn't get to have one. This is also why there is no
  "you're on a roll!" variant, tempting as it is.
- **The copy is held to the rules by a test, not by good intentions.** The logic
  suite runs every string past a regex: nothing may say late, overdue, missed,
  behind, failed, lazy, should, must, don't forget, catch up or slack, and
  nothing may mention the streak, points, credits, a goal or a score. Three of
  the first draft's own notes were caught by it and reworded — including "Slow
  is a pace, not a failure", which is *reassuring* about failure and still had
  to go. Keep the guard blunt; a rule you can argue with is not a rule.
- **The pick is a pure function of the day, never `Math.random()`.** The
  dashboard re-renders every sixty seconds (the clock tick in `App.jsx`), so a
  random pick would reshuffle the note about once a minute while you were
  reading it. Stepping through the list by a prime gives two things a hash
  doesn't: consecutive days can never collide, and you see all 28 before any
  repeat. Tapping moves by the same step, so it walks the list exactly like
  waiting does.
- **The preference is per-device, like the look.** It is deliberately *not* in
  the sync document: settings are last-write-wins and shared by the household,
  so one person turning notes off would turn them off for the other — and
  whether you want a cheerful line on your phone is about as personal as a
  preference gets. `emptyHouse()` keeps it for the same reason it keeps the look.
  On is the default, so only "off" writes a key.
- **Ninety strings would have buried `themes.js`.** They live in their own
  config keyed by theme, the way `labels` in `catalog.js` does, and for the same
  reason. A new look needs an entry here or the logic suite fails it.

---

## The Daily Dump

A private daily paper from Eddie to Yasmine: thoughts captured through the day,
published once, read on a page of her own. It is the first thing in this app
with **two privilege levels**, and almost every decision below follows from the
fact that the app had none.

- **Publishing is the only thing that changes what she can see, and a draft is
  not hidden from her — it is not sent.** An entry lives in `localStorage` until
  `publishEdition()` runs; `publishableDoc()` filters on `publishedAt` before
  anything reaches the network. So the guarantee is about where the data *is*,
  not about who is allowed to read it, which is the strongest form available
  here. A permission check can be wrong. An empty table cannot.
  There is no auto-publish, no scheduled publish, and no setting that makes one.
- **The household key is symmetric, so it cannot express this.** Both phones
  hold the same key; anything it can fetch, either phone can fetch. That is why
  the paper needed a **second secret**: `reader_key` is accepted by exactly one
  function, `hm_read_paper`, which returns published editions and nothing else.
  `tests/dump.mjs` tries the household key on the paper and the reader key on
  the household, and asserts both are refused. Do not add a function that takes
  either key and reaches anything new.
- **The private notes have no table and no function, on purpose.** For the same
  reason: there is no way to ask the server to show a row to one member of a
  household and refuse it to another, so `src/lib/yasmine.js` never leaves the
  device. The screen says exactly that rather than claiming to be secure. The
  cost — one phone only, backups are the only way it moves — is stated out loud
  in the UI, which is the trade being made.
- **The nudge is not a notification, and design rule 1 still holds.** Publishing
  opens *Eddie's* share sheet with one line and a link; he presses send. The app
  has no push, no email and no server that could contact anybody, and
  `tests/dump.mjs` re-runs `tests/note.mjs`'s guard over the shipped bundle. The
  message carries no part of the edition — a lock-screen preview would give the
  day away, which is the opposite of the point.
  Her preferences live in the dump store, and what they govern is whether the
  *share sheet is offered*, never whether something is sent.
- **Capture is the feature; everything else is support.** The box is focused on
  mount, the category defaults, saving writes locally and returns, and the box
  clears itself. Nothing in that path may ever wait on the network — design
  rule 7, same as Log. **No voice button**: `webkitSpeechRecognition` uploads
  audio to Apple or Google, and design rule 6 does not have an exception for
  convenience. The keyboard's own mic key is the user's choice, not the app's.
- **Editions are keyed by a *local* date.** `dayKey()` builds it from local
  parts rather than `toISOString().slice(0, 10)`, which is UTC: a thought at
  11pm anywhere west of Greenwich would otherwise be filed under tomorrow.
- **The published set is replaced wholesale, never patched.** Only one device
  publishes, so it always holds the whole truth, and that makes unpublishing
  simply *leaving an edition out* — one verb instead of two that can disagree.
- **Neither reset touches the Dump, except emptying the house.** `hardReset()`
  clears what you *did*; two years of letters to your fiancée are not a
  scoreboard, and deleting them to zero somebody's chore points would be the
  most destructive thing this app could do. `emptyHouse()` does take them,
  because it promises a genuinely new app — and the sheet names them first.
- **The priority score reads a status, it never computes one.** `priorityList()`
  takes the state `getTaskState()` already produced, so every away and
  fresh-start grace rule is inherited and the priority list cannot disagree with
  the task list about what is waiting. Same rule as `sceneMood()`. The weights
  live in `WEIGHTS` as data and every row shows its own breakdown — a ranking
  nobody can interrogate is an opinion with a number on it.
  Nothing on that screen is red and nothing is ever called late. Six, then
  "show the other N", like Today: a fresh phone has everything due.
- **The humidifier needed no new machinery**, and nothing like it should. It is
  an `everyNDays` task in `areas.js` with an interval you edit in the ordinary
  task editor. The freezing boost is a `coldSensitive` flag on the task, read
  against the cached forecast — a flag, not a guess from the task's name, so
  "water the tomatoes" doesn't quietly inherit it.

---

## Importing a list

`src/lib/importTasks.js`. Thirty chores through the form is thirty rounds of
tap-type-pick-save; this takes a list somebody typed in Notes.

    Kitchen: Wipe counters, 2x per week, 3
    Mop the floor, weekly, 5

- **It produces the same structures the form does.** `applyImport()` calls
  `addArea`, `addTask` and `updateTaskSettings` — there is no second way for a
  task to exist, and nothing here can invent a shape the rest of the app
  doesn't know.
- **A task that already exists is *updated*, never added again.** It goes
  through `taskSettings` exactly as editing it by hand does, so its id — and
  the history filed under it — never moves. Same for rooms, matched by display
  name.
- **It accepts what `scheduleLabel()` prints.** A list copied out of the app
  goes straight back in. If you add a schedule kind, add its words here too or
  the round trip breaks.
- **One pure transform, not a loop of provider calls.** A new room has to exist
  before its tasks can go in it and its id isn't known until it does — and one
  `setCustom` means one settings-clock stamp and one sync instead of thirty.
- **The preview is the feature, not decoration.** Nothing is written until the
  button below the list of exactly what will change. A bulk edit you can't see
  first is how somebody ends up with forty duplicated chores.
- **A bad line is named by number and skipped**, never fatal, and a room only
  gets created if something actually lands in it.

---

## Starting over

`src/lib/reset.js`. Everything else in this app is additive on purpose — hiding
a room keeps its history, ending a trip early trims it, a fresh start logs
nothing and deletes nothing. **This is the only thing that takes something
away**, so:

- **Two levels, chosen in one sheet.** *Clear the scoreboard* is the reset
  below. *Empty the house* is `emptyHouse()`: everything the reset clears plus
  every room and task, the roster, the names, your town and today's list — a
  genuinely new app. The only thing kept is the look, which is a preference
  rather than data.
- **An emptied house is a flag, not seven hides.** `custom.fromScratch` makes
  `composeAreas()` skip the built-ins entirely. Hiding them one at a time would
  be wrong on its own terms — a hidden room is offered back *by name*, and
  somebody starting over would land on a list of seven rooms asking to return,
  which is the exact wall the feature exists to avoid. One flag, one way back.
  **`isEmptyCustom()` has to count that flag**: without it an emptied house
  looks like a fresh install, `saveCustom()` drops the key, and all seven come
  back on the next load.
- **It clears what you did, keeps what you set up.** Completions and the estate
  go; `custom` is not even read by `hardReset()`, which is the cheapest possible
  guarantee that an added room or an edited task survives. Trips stay — they're
  a record of where the household was, not of what it achieved — and the
  fresh-start line goes, having nothing left to cover.
- **It is the one screen allowed to use `--alert-*`.** CLAUDE.md reserves those
  colours for things that take something away from you and everywhere else that
  would be a lie. Here it isn't.
- **Two taps, with the real numbers in between.** `resetSummary()` counts the
  entries and purchases so the confirmation states the cost rather than being
  vague about it, and a backup is offered right there.
- **It has to reach the server** — see the `reset_at` note under sharing below.
  Re-running `supabase/schema.sql` is a manual step; without it the reset works
  locally and the sheet says why the shared copy came back.

---

## Going away, and starting fresh

`src/lib/away.js` holds the dates that soften the schedule, and `applyGrace()`
at the end of `getTaskState()` is the only thing that reads them. There are two,
and they must stay in one place: a second module would be a second opinion about
what "behind" means.

**Start fresh** (`freshStartAt`) draws a line under a backlog. Anything not
logged since reads as *due* rather than *overdue*, and once it is logged its own
clock takes over again with no flag to clear. It is deliberately derived from
`lastDone` rather than rewriting any schedule maths, and it **logs nothing and
deletes nothing** — the streak, the history and the credit balance must come out
the other side identical. `tests/fresh-start.mjs` asserts exactly that, byte for
byte.

**Away** is a window of days when the house is empty. `src/lib/away.js` holds a **list** of
them — not one slot, because the streak has to span trips taken months ago and a
single slot forgets the older one.

- **It is household-wide, not per person.** Away means nobody is home and the
  house isn't making mess. If one person travels and the other stays, the chores
  still need doing and this should be off. The streak is already household-wide,
  so this is consistent.
- **One place decides.** `applyAway()` runs at the end of `getTaskState()`, so
  all nine schedule kinds are covered by one rule and everything downstream —
  the queue, progress bars, the credits scene — inherits the same answer. Do not
  add a second "are we away" check anywhere, for the same reason there is only
  one definition of overdue.
- **Done stays done** while away: you might well log something from the road.
- **Coming home is a list, not a reckoning.** For `GRACE_DAYS` after a trip,
  overdue reads as due. After that the app is honest again — the litter really
  does need doing.
- **Ending a trip early trims it, it doesn't delete it.** You really were away
  for the days you were away, and the streak still needs to know that.

---

## Things that will bite you

- **`.ics` line folding is measured in bytes, not characters.** An em dash in a
  task note can push a line past the 75-octet limit and break the import. This
  was a real bug; `foldLine()` in `calendar.js` handles it.
- **Re-exporting the calendar relies on stable UIDs + an incrementing
  `SEQUENCE`** stored in localStorage. Don't reset that state or every re-export
  duplicates events in the user's calendar.
- **Tailwind only keeps classes it can literally see.** `` `bg-${color}-500` ``
  compiles to nothing. That's why area colors are CSS variables, not class names.
- **Nested interactive elements.** A `<button>` containing an `<input>` means the
  obvious tap does the wrong thing (and it's invalid HTML). This shipped once in
  the household screen and had to be rewritten.
- **localStorage is per-device.** There is no sync. Backups are the only recovery
  path, which is why the backup feature exists — don't quietly remove it.
- **The app must work with no signal.** Tags get tapped at the coop and in the
  basement. A service worker (via `vite-plugin-pwa`) precaches the whole shell,
  and `tests/offline.mjs` asserts a tag tap still opens its room with the
  network off. Anything that makes first paint depend on the network — a font
  from a CDN, a blocking API call — breaks the tap that matters most.

---

## Sharing between devices

Optional, off until someone turns it on. `supabase/schema.sql` is the whole
backend: three tables with RLS on and **no policies at all**, plus two
`security definer` functions that check a household key. The published anon key
therefore grants nothing by itself.

- **Completions are events**, keyed by `(household, task, instant)`. Merging is
  a union, so two phones logging offline both arrive and pushing the same event
  twice changes nothing. This is why sync needed no conflict resolution.
- **`reset_at` is the one exception to the union**, and it exists because the
  union is otherwise total. Wiping a phone locally achieves nothing while the
  household still holds the history — the next sync hands it straight back — and
  clearing the server isn't enough either, because the *other* phone still has
  its copy and pushes it back. So `hm_reset` stamps the instant on the
  household: `hm_sync` refuses incoming events older than it, and hands it back
  so every device drops its own copy of what came before. Anything logged since
  survives, so a phone that was offline all week keeps that week's work. This
  was found by the two-phone test, which watched four rows reappear one
  `hm_sync` after they were deleted.
- **Settings are last-write-wins** — one JSON document holding names, rooms and
  the roster. The timestamp attached to a push comes from
  `src/lib/settingsClock.js`, which the providers stamp on real user actions.
  **Do not try to infer "the user edited something" by diffing state**: a
  document that has round-tripped through Postgres comes back with different
  key order, the diff sees a change that never happened, and a device that only
  *read* the settings overwrites the other phone's edits. That bug was built,
  found by the two-phone test, and replaced with the explicit clock.
- **Purchases ride in the settings document**, so they are last-write-wins too.
  Two phones buying in the same few seconds can cost one of them a purchase —
  worst case a refunded credit, never corruption. Making it merge properly would
  mean an event log per purchase, which is not worth it for a shop full of
  decoration. If it ever is, model it the way completions are modelled.
- The client talks to PostgREST over plain `fetch` — no Supabase SDK — so
  `tests/fake-supabase.mjs` can stand in for the real thing and the request
  shapes get exercised for real.
