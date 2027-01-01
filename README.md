# 🏠 Home Maintenance Dashboard

A low-friction home maintenance and cleaning tracker. Tap an NFC tag on the
wall, the right list opens on your phone, you tap **Log**, and you're done.

**Built around a few rules:**

- **No notifications.** Nothing buzzes at you. You log things when you do them.
- **No guilt.** Tasks that aren't your problem today say "resting," not "late."
  A quiet day reads as 100%, not 0%.
- **Nothing to sign into.** No accounts, ever. Your data lives on your phone;
  sharing it with someone is a private link, not a login.
- **One tap to log.** Tap the tag, tap Log. That's the whole ritual.
- **Works with no signal.** The whole app is cached on your phone after the
  first visit, so a tag still opens instantly at the coop or in the basement.

---

## Three looks

Tap the button in the top right to switch. Your tasks, history, streak, and
points are identical in all three — it's paint, not plumbing.

| | |
|---|---|
| **Homestead** | Soft daylight. Calm and plain. Credits build a windowsill garden. |
| **Starship** | Your house, in orbit. Deep space behind the glass, a drifting starfield, a planet turning below, cyan console panels. Areas become *decks*, recent activity becomes the *ship's log*, and credits fit out a ship. |
| **Cats** | A warm afternoon and four opinions. Credits buy cats, and things for cats. |

The starfield is drawn with plain `<div>`s and CSS — nothing to download, and it
holds a steady 60fps on a phone. If your phone has **Reduce Motion** turned on,
all of it sits still automatically. The scenes are inline SVG for the same
reason: there is no image to wait for, so they work with the phone in aeroplane
mode like everything else.

See [Adding your own theme](#adding-your-own-theme) below.

---

## The areas

| Area | Tag URL | Tasks |
|---|---|---|
| Litter Boxes | `#litter` | Scoop (Mon/Wed/Fri), full change (every 2 weeks) |
| Bathroom 1 | `#bathroom-1` | Deep clean (week 1 of 3), mirror (2x/wk), supplies (weekly) |
| Bathroom 2 | `#bathroom-2` | Deep clean (week 2 of 3), mirror (2x/wk), trash (2x/wk) |
| Bathroom 3 | `#bathroom-3` | Deep clean (week 3 of 3), mirror (2x/wk), supplies (weekly) |
| Kitchen | `#kitchen` | Dishes (daily), fridge check (Fridays) |
| Laundry | `#laundry` | Wash & dry, fold & put away (weekends) |
| Chickens | `#chickens` | Food & water (weekly), check-in (every 3–4 days), deep clean (quarterly) |

The three bathrooms deep-clean on a rotation, so only **one** bathroom is ever
asking for a deep clean in a given week. The other two sit quiet.

---

## Running it on your computer

You need [Node.js](https://nodejs.org) installed. Then:

```bash
npm install     # once, to download the dependencies
npm run dev     # start it up — open the http://localhost:5173 link it prints
```

Other commands:

```bash
npm run build     # build the production version into dist/
npm run preview   # preview that production build locally
npm run check     # run the tests (1243 checks)
```

`npm run check` drives a real browser through the app — logging, persistence,
NFC routing, themes, renaming, backups, the lot. It needs Google Chrome
installed; no browser is downloaded during `npm install`. If it can't find one:

```bash
CHROME_PATH="/path/to/chrome" npm run check
```

Run it before pushing. GitHub Actions runs the same command on every push and
pull request, but a red tick five minutes later is a slower way to learn.
See [CLAUDE.md](CLAUDE.md) for how the code is organised.

---

## Rooms and tasks — no code needed

Open any room and tap the **✏️ pencil** in its header, or use **Add a room** at
the bottom of the room list. From there you can:

- **Rename** the room, its subtitle, and every task in it
- **Change its icon and color** from a picker
- **Add a task**, with any of the schedules below and its own point value
- **Edit any task** — tap the ⌄ next to it to change what it's worth, how often
  it's due, and whether it can be logged more than once. Built-in chores and
  ones you invented are edited the same way, and *Back to the original* undoes
  it. Your history is filed under the task, not its settings, so none of this
  costs you a streak.
- **Remove a task**, or **remove the room itself**
- **Reset this room** to undo all your renaming

**Nothing is ever really deleted.** A room you created is removed outright; a
built-in room is only *put away* and reappears under "Put away" at the bottom of
the room list, with its history intact. Task history is kept either way, so
bringing something back brings its streak back too.

**Your NFC tags keep working.** A tag points at the room's *id* (`#bathroom-1`),
never its name — so "Bathroom 1" can become "Kids' Bathroom" without touching a
sticker, and your streak and history stay intact. A room you add gets its own id
and its own address (`#garage`) the moment you create it; check **NFC tag setup**
for the exact URL.

All of this lives in your browser alongside your history. To change the rooms for
everyone, on every device, edit `src/config/areas.js` instead — that file is
still the starting point every browser sees.

---

## Changing your tasks

**Everything you'd want to edit is in one file: [`src/config/areas.js`](src/config/areas.js).**

Add a room, rename a chore, change how often something happens — it's all there,
with comments. You don't need to touch anything else. Save the file and the page
updates instantly while `npm run dev` is running.

### The schedule types

| Write this | It means |
|---|---|
| `{ kind: 'daily' }` | Every day |
| `{ kind: 'weekdays', days: [1, 3, 5] }` | Mon, Wed, Fri (`0` = Sunday) |
| `{ kind: 'timesPerWeek', times: 2 }` | Any 2 days a week, your pick |
| `{ kind: 'weekly' }` | Once a week, any day |
| `{ kind: 'weeklyOn', day: 5 }` | Every Friday |
| `{ kind: 'weekend' }` | Saturday or Sunday |
| `{ kind: 'rotatingWeek', cycle: 3, offset: 0 }` | Your turn 1 week in every 3 |
| `{ kind: 'everyNDays', days: 14 }` | 14 days after you last did it |
| `{ kind: 'everyNMonths', months: 3 }` | Quarterly |

**A note on the difference:** `weekly` resets every Monday whether or not you did
it. `everyNDays` counts from the last time you actually logged it — better for
things like litter changes, where what matters is how long it's been.

### Adding a new area in code

You can add rooms from inside the app (above) — this is for changing the
defaults that every browser starts from. Add a block to the `AREAS` list in
`src/config/areas.js`:

```js
{
  id: 'garage',                 // this is also the NFC URL: yoursite.com/#garage
  name: 'Garage',
  subtitle: 'Tools & bins',
  icon: Car,                    // import it at the top from 'lucide-react'
  color: 'violet',              // any palette from PALETTES
  tasks: [
    { id: 'garage-sweep', name: 'Sweep floor', schedule: { kind: 'weekly' }, points: 5 },
  ],
}
```

Give every area and task an `id` that you never change afterward — the ids are
how your completion history is stored. Renaming an id starts that task's history
over from scratch.

---

## Adding your own theme

No component hardcodes a color. Every one reads CSS variables, so a theme is
three small edits:

**1. The colors** — add a block to `src/index.css`:

```css
[data-theme='cabin'] {
  --canvas: #1c1917;      /* page background */
  --surface: #292524;     /* card background */
  --line: #44403c;        /* card border */
  --ink: #fafaf9;         /* main text */
  --accent: #f97316;      /* buttons */
  /* ...copy the rest of the keys from an existing block */
}
```

**2. The words** — add an entry to `src/config/themes.js` with the same id. The
`copy` object renames anything on screen, so a theme can call areas "cabins" or
points "chores" if that's what makes you want to open it.

**3. The area colors** — add a variant to `makePalette` in
`src/config/areas.js` so the seven areas know how to look in your new theme.

That's it — your theme shows up in the picker automatically. Set `flavor: 'space'`
to reuse the starfield backdrop, or leave it `'plain'`, and point
`progression.sceneKind` at whichever credits scene suits it. A brand new scene
means a fourth component in `src/components/scenes/` and a `labels` entry for
your theme on every item in `src/config/catalog.js` — the test suite fails an
item that's missing one.

---

## How the statuses work

| Status | Meaning |
|---|---|
| 🔵 **Due** | It's time. Go do it. |
| 🔴 **Overdue** | Well past due, or it's the last day of the window. |
| 🌙 **Resting** | Not your turn today. Shows when it comes back around. |
| 🕐 **Upcoming** | Scheduled, not yet. |
| ✅ **Done** | Finished for now. Tap **Undo** if you tapped Log by accident. |

**Streak** = days in a row you logged *something*. It counts today or yesterday
as the anchor, so an evening person doesn't lose it at midnight.

**Points** are a weekly score that resets Monday. Bigger jobs are worth more.
The weekly goal is just the total of everything scheduled that week — hitting
100% is not the point, and nothing bad happens if you don't.

---

## NFC tags

**The app tells you what to write.** Tap **NFC tag setup** at the bottom of the
dashboard: it lists the master tag plus every area, with a Copy button for each
one. The addresses are built from whatever URL you're currently using, so they
can't drift out of date — add an area to the config and its tag appears in the
list automatically. Open the app on your real domain before copying, and the
addresses are the ones you actually want on your tags.

See **[NFC_TAGS.md](NFC_TAGS.md)** for what to buy, where to stick them, and the
gotchas (metal surfaces, weatherproofing, locking a tag).

---

## Calendar export

**Export to iPhone Calendar** at the bottom of the dashboard downloads a
`home-maintenance.ics` file. Open it on your iPhone and Calendar offers to add
everything as repeating all-day events.

Deliberately, these events have **no alerts attached**. They're there to glance
at, not to nag. Logging still happens in the app.

**Re-exporting is safe.** Every event keeps the same UID for the life of the
task and each export bumps its `SEQUENCE`, which is the iCalendar way of saying
"this is a newer version of an event you already have" — so a calendar updates
what it has rather than stacking a second copy. Tasks you've deleted since the
last export are re-sent as cancellations so they clear out too. (How thoroughly
that happens is up to the calendar app; Apple Calendar and Google Calendar both
honour UID + SEQUENCE.) So: change your schedule, re-export, open the file.

---

## History

**History** in the setup list shows your current and best streak, a heatmap of
the last 12 weeks, and every entry grouped by day. Tap any square to see that
day's count.

The heatmap uses one color in four steps — darker means a busier day in
Homestead, brighter means a busier day in Starship — with a neutral square for
"nothing logged". Both ramps were checked for monotone lightness, visible gaps
between steps, and contrast against their own background.

---

## Chores you do more than once

Some things get done three times a day. Open the room, tap ⌄ next to the task
and turn on **Can be logged more than once**. The Log button stops disappearing
after the first tap, the card shows a ×2, ×3, and every tap is worth its full
points and credits again.

---

## When the list has got away from you

**Setup → Start fresh.** Draws a line under the backlog: everything stays on the
list, it just stops being described as late.

It is the honest version of a reset. It marks nothing as done, so it can't hand
you points or credits you didn't earn; it deletes nothing, so your history,
streak and balance come out exactly as they went in; and the moment you log one
of those chores, that one goes straight back to its normal schedule. You can
undo it whenever you want the full picture back.

Overdue chores are amber rather than red, for the same reason. Red is reserved
for things that actually take something away from you.

---

## Today

One screen for the morning, reached from **Today** on the dashboard. Three
things, in this order:

**The weather** for wherever you are. Type a town or a ZIP into
**Weather and the drive** and it's saved for good; the forecast comes from
[Open-Meteo](https://open-meteo.com), which needs no account and no API key.
The last reading is kept on your phone, so with no signal you get this
morning's numbers and the time they were taken rather than an error — and if
you never fill this in, nothing is ever looked up.

It resolves **towns and postcodes, not street addresses**, which is all a
forecast needs.

**The drive to work.** Put your work address in the same form and you get a
**Drive to work** button that opens Apple or Google Maps with directions
already set, live traffic and all. There's no routing API behind it and no key
to get: your address only ever goes into the maps app, and the route starts
from wherever you actually are rather than from a stored home address.

**What's on the plate** — the chores that are due, exactly as the front page
ranks them, plus anything you type in yourself ("call the vet", "pick up
feed"). Those typed items are just a list: they earn no points, they never
touch your streak, nothing about them is ever called late, and they stay on the
device you wrote them on. Tick one off and it drops to the bottom; it clears
itself the next day.

---

## The Daily Dump

A private daily newspaper, written through the day and sent once — reached from
**Daily Dump** on the dashboard, or by putting `https://homemaintenance.app/#dump`
on your home screen, which opens straight into the text box.

### Capture

One box, already focused. Type the thing, optionally tap a chip (Thought,
Appreciation, Idea, Ask, Funny, Wedding, House — it defaults to Thought and
never makes you choose), and press **Save it**. The box clears itself so the
next thought needs no navigation. It writes to your phone and returns; nothing
waits on a signal, so this works in the car and at the coop.

There's no voice button on purpose: browser speech recognition uploads your
audio to Apple or Google, and nothing in this app sends anything anywhere
without saying so. Your keyboard's own microphone key does the same job and is
your choice rather than the app's.

### Review and publish

**Today's edition** lists what you've written. Edit an entry, delete it,
reorder it, or hold it for another day. Add a headline and a sign-off if you
want them — both optional.

Then **Publish**. That is the only thing in the app that changes what Yasmine
can see, and until you press it nothing you've written exists anywhere but your
phone. Not "hidden from her" — *not sent*. There is no auto-publish and no
setting that creates one.

After publishing you can still edit the day, and the change shows on her page
next time she opens it. **Unpublish** takes the whole day back down.

### How she gets it

Her page lives at an unguessable link of its own, and it is **read-only**.
There are no accounts in this app to hang a login on, so instead she gets a
second secret — a *reader key* — that is accepted by exactly one database
function, which returns published editions and nothing else. It cannot read
your chores, your settings, your drafts or your private notes. If the link ever
goes astray, it costs you the paper and nothing else.

Her page caches what she's read, so it works with no signal, and it asks search
engines to stay away three separate ways (the content is never in the page
source, there's a `noindex` tag, and `robots.txt` disallows everything).

### The one message

When you publish, **your** share sheet opens with one short line — "Today's
edition is ready ❤️" — and the link. You press send. On an iPhone, Messages is
the first option in that sheet.

The app never sends anything itself. It has no push, no email and no way to
reach anybody, and the test suite fails the build if notification APIs so much
as appear in the shipped JavaScript. A person telling his fiancée he wrote her
something is not an app deciding to interrupt her, and only the first of those
is on offer here.

The message deliberately contains **no part of the edition** — the point is
that she opens the paper to find out.

**To change her notification settings:** Settings → The Daily Dump.
*Tell her when I publish* turns the message off entirely (the edition still
goes live, she just finds it when she looks). *Quiet hours* — 9pm to 8am by
default — holds the message back without holding back the edition.

### Yasmine notes

A private list of likes, dislikes and things she's asked for, under
Settings → The Daily Dump → **Yasmine notes**. Seeded with six to start.

**This one never leaves your phone.** It is not synced, not published, and
there is deliberately no table and no function for it on the server. That is
the honest version of "private" in an app where both phones share one household
key: a permission check would be easier to build and a lie to show you, because
anything that key can fetch, either phone can fetch. It does ride in your
backup file, so treat that file as private.

Link an ask to a maintenance task and it shows up in **What matters** with a
quiet "Yasmine asked" tag, scoring above everything else.

### What matters

One list, ordered by a score you can open up. Every row shows the components
that put it where it is:

| | |
|---|---|
| Yasmine asked for this | +40 |
| Has been waiting a while | +30 |
| Due today | +15 |
| Freezing out — water will ice up | +25 |
| Worth *n* | +*n*/2 |

The freezing one is the recurring winter problem: the coop waterer ices over.
Tasks flagged `coldSensitive` rise up the list when the cached forecast says
it's at or below freezing. Nothing here is red and nothing is ever called late
or missed — it's a running order, not a report card.

Six first, then **Show the other N**, same as Today.

### Exporting it

Settings → The Daily Dump → **Export the Dump** saves everything — published
editions, unpublished drafts and the private notes — as one Markdown file meant
to be read. The machine-readable copy is in the ordinary backup file
(Settings → Your data → Back up my data), which is what a restore uses.

Neither reset touches the Dump, except **Empty the house**, which says so
before it does it.

---

## The WiFi

Put a sticker by the door pointing at `https://homemaintenance.app/#wifi`. A
guest taps it and gets the network name, a short quiz, and — once they've
earned it — the password.

It works on a phone that has never opened this app: no setup, no welcome
screen, and nothing is stored on their device at all.

The quiz is nine questions, open book, with no score and no time limit. Get
them all right and there's one last thing: type every answer again, run
together with no spaces, one character at a time. Pasting is refused.

**Edit `src/config/wifi.js`** to change the network name, the password or the
questions, then redeploy. ⚠️ Whatever you put there is compiled into the page
and can be read by anyone who opens the source — the quiz is a bit of fun on
the way to the password, not a lock on it. Don't put a password there you'd
mind a stranger seeing.

---

## Importing a list

**Setup → Import a list.** For when you'd rather type the whole house in at once
than tap through the form thirty times. One chore per line:

```
Kitchen: Wipe the counters, 2x per week, 3
Mop the floor, weekly, 5
Garage: Sweep the floor, every 2 weeks
Tidy the bench, 7
```

The room carries down until you name another one. How often and how many points
are both optional — leave them out and it's once a week, worth 3.

It understands *daily*, *weekly*, *weekends*, *2x per week*, *every 3 days*,
*every 2 weeks*, *monthly*, *every 6 months*, *mon · wed · fri* and *every
Friday* — the same words the app prints, so a list copied out of it goes
straight back in.

**You see exactly what will happen before it happens**, including which lines it
couldn't read and why. **A chore you already have is updated, not duplicated** —
its history stays attached and only what it's worth and how often it comes round
change. Nothing is written until you tap the button.

---

## Starting over

**Settings → Start again.** Two ways to begin again, and it asks which:

**Clear the scoreboard** puts the numbers back to zero: every logged
completion, every purchase, your streak, your points and your credit balance.

What it does **not** touch is everything you set up — every room and task you
added, every task you edited (points, schedule, repeat, whose job it is), your
household, your names, your town and your trips. You're not rebuilding the app,
you're clearing the score.

**Empty the house** does all of that *and* deletes every room and task — the
seven the app came with and every one you've added — along with your household,
your names and your town. You land on an empty list with two ways to fill it:
paste a whole list in at once, or add rooms one at a time. The only thing kept
is the look you chose. If you change your mind, the starter rooms can be brought
back from Settings.

Either way it states the exact numbers before you commit, offers a backup first,
and needs two taps. It cannot be undone.

If sharing is on it clears the household's shared copy too, and every phone in
the household starts over — otherwise the other one would simply hand it all
back on the next sync. That needs `supabase/schema.sql` re-run once in the
Supabase SQL editor; until it is, the app will tell you the shared copy is still
there rather than pretending.

---

## Going away

**Setup → Away.** Pick two dates, or tap *This weekend* / *A week*. While you're
gone:

- Nothing reads as due. Every room says all clear.
- Your streak carries straight over the gap instead of resetting.
- The credits scene stays lively.

The day you get home, everything comes back — worded gently for the first day,
so you get a to-do list rather than a wall of red. After that it's honest again.

It applies to the **whole household**, because it means the house is empty. If
someone stays home, leave it off and let them log as usual. Past trips are kept
so your streak still reads correctly months later, and ending one early trims it
rather than pretending you never went.

---

## Credits and your windowsill

Everything you log is worth points. Points measure the week and reset on Monday;
**credits** are the same numbers kept forever, and they buy things.

The balance sits on the dashboard, under your streak. Tapping it opens a scene
that is yours to build: a plant, a pot glaze, a view, the weather outside, and a
few small joys — plus more plants (name them if you like), and plant food that
perks everything up for a day. In Starship the same purchases are a hull, a
livery, a dock, whatever you're flying through, and a decal; in Cats they're a
cat, a coat, a room, the weather, and a collar.

Eighteen things to buy, 50–320 credits each. A fully kept week is about 120, so
the cheap end is a couple of days and the whole catalogue is a few months.

**Try before you buy.** Tap any item's name and it appears in the scene above,
with a bar telling you what it costs and that nothing has been spent. That works
for things you can't afford yet, which is the point — it's how you decide what
you're saving for.

Three things it deliberately does *not* do:

- **Nothing is ever locked behind a purchase.** Every chore, every screen and
  every number works exactly the same whether you own nothing or everything. It
  is decoration, start to finish.
- **Nothing decays.** If something is overdue the light goes low and the cat goes
  to sleep — that's the whole range. Nothing dies, breaks or gets taken away, and
  one log brings the sun back.
- **Credits are per person, not per phone.** Yours are built from what *you*
  logged, so you and your fiancée each build your own scene and it follows you to
  whichever phone you pick up.

---

## Whose job is it

Once there's more than one person in the household, every chore can be given to
somebody. Open a room, tap **Edit room**, open a task, and pick under **Whose
job**:

- **Anybody** — the default, and where most chores should stay.
- **A person** — their name shows on the card.
- **Take turns** — whoever didn't do it last time is up next. It's worked out
  from who actually logged it, so it stays right even if you both do it out of
  order.

**It's a reminder, not a lock.** Anyone can still log anything in one tap, and
nothing anywhere says somebody missed their turn. There's a **Mine** button on
the dashboard queue that narrows it to your chores — plus everything nobody has
claimed, because that's still yours to worry about too.

---

## Who's logging

With one person, nothing changes. Add someone under **Who's logging** and:

- A initials chip appears in the header showing who gets credit right now
- Each completion records who did it
- Recent activity and History show the name next to each entry
- The household screen shows each person's points for the week

It's about credit, not accounts — everyone shares the same device and the same
history. Removing someone leaves their past entries in place.

---

## Sharing with the rest of the household

**Setup → Share with another device.** One tap turns on a shared household and
gives you an invite link; anyone who opens it joins. From then on every phone
sees the same rooms, the same history and the same streak, and anyone can log.

- **Your existing history comes with you** — it uploads on the first sync.
- **Logging still works with no signal.** Every tap saves locally first; the
  phone catches up when it can. Two people logging offline both arrive, because
  completions merge rather than overwrite.
- **No accounts and no passwords.** A household is an unguessable id plus a key,
  and the invite link carries both — so treat it like a house key and send it to
  the people who live here, not a group chat.
- **Turning it off** on a device leaves that device's history intact.

The backend is your own Supabase project (free tier, and this uses kilobytes of
it). `supabase/schema.sql` sets it up in one paste — see the comments at the top
for how the security model works.

---

## Your data

Everything is stored in your browser's `localStorage` — your completions under
`home-maintenance-dashboard/v1`, your chosen theme under
`home-maintenance-dashboard/theme`. That means:

- ✅ No account, no server, no one else can see it.
- ✅ No analytics, no telemetry, no third-party scripts. The **only** thing that
  ever leaves your phone is the town you type into the Today screen, sent to
  Open-Meteo for the forecast — and only once you've filled it in.
- ⚠️ It's **per browser and per device.** Logging on your phone won't show up on
  your laptop, and clearing your browser data erases your history.

**So back it up.** The dashboard has **Back up my data**, which saves a small
`.json` file with your whole history and your custom names, and **Restore from a
backup**, which reads one back in. That file is the only thing standing between
you and starting over, and it's how you move to a new phone. Worth doing once a
month, or before you clear your browser.

That's the tradeoff for having zero setup and zero hosting cost. If you later
want history synced across devices automatically, that's the point where a real
backend (Supabase or Firebase) makes sense.

---

## Deploying

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for the Vercel walkthrough and pointing a
custom domain at it.

---

## Project layout

```
src/
├── config/
│   ├── areas.js        ← YOUR HOME. Edit this to change rooms and chores.
│   ├── catalog.js      Everything credits can buy
│   ├── dump.js         The Daily Dump's categories
│   └── themes.js       The looks you can switch between
├── theme/
│   └── ThemeProvider.jsx   Holds the current theme, remembers your choice
├── state/
│   ├── NamesProvider.jsx   Your custom room and task names
│   ├── AreasProvider.jsx   Built-in rooms + yours, merged into one list
│   ├── PeopleProvider.jsx  The household
│   └── EstateProvider.jsx  What each person has bought
├── lib/
│   ├── date.js         Date helpers (weeks, streak-safe day math)
│   ├── schedule.js     Decides if a task is due, resting, overdue, done
│   ├── stats.js        Streaks, points, progress bars
│   ├── storage.js      Reads and writes localStorage
│   ├── names.js        Custom names (ids never change)
│   ├── custom.js       Rooms and tasks you added, rooms you put away
│   ├── people.js       The household and who's logging
│   ├── credits.js      Credits earned and spent, and how lively the scene is
│   ├── estate.js       Purchases, kept per person
│   ├── dump.js         Thoughts, editions, publishing
│   ├── yasmine.js      The private notes — never leaves the device
│   ├── paper.js        Her link, her offline copy, and the share sheet
│   ├── priority.js     The transparent score behind "What matters"
│   ├── backup.js       Backup and restore files
│   └── calendar.js     Builds the .ics calendar file
├── components/
│   ├── Dashboard.jsx      The master view: stats, what's due, area cards
│   ├── AreaView.jsx       A single area, opened by an NFC tag
│   ├── TaskCard.jsx       One task row with its Log button
│   ├── ThemePicker.jsx    The "choose a look" sheet
│   ├── EditAreaSheet.jsx  Rename / restyle / add tasks / remove a room
│   ├── ScheduleFields.jsx The "how often" picker
│   ├── HistorySheet.jsx   Streaks, heatmap, every entry
│   ├── HouseholdSheet.jsx Who's logging
│   ├── EstateScreen.jsx   Credits, the shop and your scene
│   ├── CaptureScreen.jsx  The ten-second box
│   ├── EditionScreen.jsx  Review and publish
│   ├── PaperScreen.jsx    Her newspaper — read-only, published only
│   ├── NotesScreen.jsx    The private list
│   ├── PriorityScreen.jsx What matters, and why
│   ├── scenes/            The scene art, one component per look
│   ├── TagSetup.jsx       What to write on each NFC tag
│   ├── SpaceBackdrop.jsx  Starfield, nebulae and planet (CSS only)
│   ├── Sheet.jsx          The shared pop-up panel
│   └── ProgressBar.jsx
├── index.css           Theme color variables live here
└── App.jsx             Routing (via the URL hash) and app state
```

Built with React, Vite, Tailwind CSS, and [Lucide](https://lucide.dev) icons.
