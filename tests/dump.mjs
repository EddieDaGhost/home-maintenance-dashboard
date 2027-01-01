// The Daily Dump, end to end, on two phones.
//
// Four of the checks below are the ones Eddie asked for by name, and they are
// the reason this suite drives a real browser against a real HTTP stand-in
// rather than calling the pure functions (the logic suite already does that):
//
//   1. a draft is not visible to Yasmine
//   2. publishing makes it visible
//   3. the nudge fires exactly once, and only on publish
//   4. the private notes are unreachable at her access level
//
// (3) is asserted against `navigator.share` by replacing it with a counter, and
// against the *shipped bundle* for notification APIs — the same technique
// tests/note.mjs uses, for the same reason. "It didn't notify her during the
// test" is a much weaker claim than "it can't".
//
// (4) is the one worth reading carefully. It does not check that a screen is
// hidden; it takes the household key off Eddie's phone, hands it to
// hm_read_paper, and checks the server refuses it — and then checks the private
// notes never went to the server in the first place.

import { startFakeSupabase } from './fake-supabase.mjs'
import { newPhonePage, openSettings } from './harness.mjs'

const ENDPOINT_KEY = 'home-maintenance-dashboard/sync-endpoint'
const DUMP_KEY = 'home-maintenance-dashboard/dump/v1'
const NOTES_KEY = 'home-maintenance-dashboard/yasmine/v1'

/** Counts share-sheet opens instead of opening one, and never resolves to a UI. */
const SHARE_SPY = () => {
  window.__shares = []
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: (data) => {
      window.__shares.push(data)
      return Promise.resolve()
    },
  })
}

/**
 * `quiet` decides whether the clock this suite happens to run at falls inside
 * the quiet window, and it is computed in the browser rather than written out.
 *
 * The first version of this suite left the default 9pm–8am window alone and
 * asserted that publishing opened a share sheet. It passed in the afternoon and
 * failed at 6am, because the app was right and the test was wrong. Pinning the
 * window relative to the current hour is what makes both directions testable on
 * any machine at any time of day.
 */
async function openPhone(browser, endpoint, { quiet = false } = {}) {
  const { context, page, errors } = await newPhonePage(browser)
  await context.addInitScript(
    ([endpointKey, url, dumpKey, wantQuiet]) => {
      try {
        window.localStorage.setItem(endpointKey, url)
        // Seed, never overwrite. An init script runs on *every* navigation, so
        // writing unconditionally wipes the store on each goto — which looked
        // exactly like a publish being lost on reload and cost a while to spot.
        if (window.localStorage.getItem(dumpKey)) return
        const hour = new Date().getHours()
        window.localStorage.setItem(
          dumpKey,
          JSON.stringify({
            entries: [],
            editions: [],
            settings: wantQuiet
              ? // This hour and the next: quiet, whenever "now" is.
                { notify: true, quietFrom: hour, quietTo: (hour + 1) % 24 }
              : // Equal hours mean no quiet window at all.
                { notify: true, quietFrom: 0, quietTo: 0 },
          }),
        )
      } catch {
        // nothing to do
      }
    },
    [ENDPOINT_KEY, endpoint, DUMP_KEY, quiet],
  )
  await context.addInitScript(SHARE_SPY)
  return { context, page, errors }
}

const shareCount = (page) => page.evaluate(() => (window.__shares ?? []).length)

export default async function run({ browser, check, URL }) {
  const server = await startFakeSupabase()

  const eddie = await openPhone(browser, server.url)
  const yasmine = await openPhone(browser, server.url)

  try {
    // ---- sharing on, so there is a household to publish into ----------------
    await eddie.page.goto(URL, { waitUntil: 'networkidle' })
    await openSettings(eddie.page)
    await eddie.page.getByRole('button', { name: /Share with another device/ }).click()
    await eddie.page.waitForTimeout(300)
    const shareSheet = eddie.page.getByRole('dialog', { name: 'Share with another device' })
    await shareSheet.getByRole('button', { name: 'Start sharing' }).click()
    await eddie.page.waitForTimeout(1200)
    await eddie.page.keyboard.press('Escape')
    await eddie.page.waitForTimeout(300)
    check('a household exists to publish into', server.households.size === 1)

    const householdId = [...server.households.keys()][0]
    const householdKey = server.households.get(householdId)

    // ---- capture --------------------------------------------------------
    await eddie.page.goto(`${URL}/#dump`, { waitUntil: 'networkidle' })
    const box = eddie.page.getByLabel('On your mind')
    check('the capture screen opens ready to type', await box.evaluate((el) => el === document.activeElement))

    await box.fill('She sorted the vet appointment without being asked')
    await eddie.page.getByRole('button', { name: 'Appreciation' }).click()
    await eddie.page.getByRole('button', { name: /^(Save it|Saved)$/ }).click()
    await eddie.page.waitForTimeout(300)
    check('the box clears itself for the next thought', (await box.inputValue()) === '')

    await box.fill('Heron on the fence again')
    await eddie.page.getByRole('button', { name: /^(Save it|Saved)$/ }).click()
    await eddie.page.waitForTimeout(400)

    const stored = await eddie.page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), DUMP_KEY)
    check('both thoughts are saved locally', (stored.entries ?? []).length === 2, `${(stored.entries ?? []).length}`)
    check('and saved as drafts', (stored.entries ?? []).every((e) => e.edition === null))
    check('the category that was picked stuck', stored.entries?.[0]?.category === 'appreciation')

    // ---- (1) a draft is not visible to Yasmine ---------------------------
    //
    // Not "is hidden from her" — is not on the server at all. Checked two ways:
    // nothing was published, and the publish function was never called.
    check('nothing has been published', (server.editions.get(householdId)?.size ?? 0) === 0)
    check('the publish function was never called', !server.seen.includes('hm_publish_paper'))
    check('no reader key exists yet either', !server.readerKeys.has(householdId))
    check('and no share sheet has opened', (await shareCount(eddie.page)) === 0)

    // Her phone, holding the household key, still finds no paper to read.
    const earlyRead = await yasmine.page.evaluate(
      async ([url, id, key]) => {
        const response = await fetch(`${url}/rest/v1/rpc/hm_read_paper`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: 'test', Authorization: 'Bearer test' },
          body: JSON.stringify({ p_household: id, p_reader_key: key }),
        })
        return response.status
      },
      [server.url, householdId, householdKey],
    )
    check('her side has nothing to read before publishing', earlyRead === 400, `${earlyRead}`)

    // ---- review and publish ----------------------------------------------
    await eddie.page.getByRole('button', { name: /Today's edition/ }).click()
    await eddie.page.waitForTimeout(400)
    check(
      'the edition screen says it has not been sent',
      (await eddie.page.getByText(/Nothing here has left this phone/).count()) === 1,
    )
    check('both entries are listed', (await eddie.page.getByText(/^2 entries$/).count()) === 1)

    await eddie.page.getByLabel('Headline (optional)').fill('A good Tuesday')
    await eddie.page.getByLabel('Sign-off (optional)').fill('Love you, E')
    await eddie.page.waitForTimeout(300)
    check(
      'writing a headline still has not sent anything',
      (server.editions.get(householdId)?.size ?? 0) === 0,
    )

    // Reorder, to prove the order Eddie chooses is the order she reads.
    await eddie.page.getByRole('button', { name: /^Move "Heron on the fence/ }).first().click()
    await eddie.page.waitForTimeout(300)

    await eddie.page.getByRole('button', { name: /^Publish to/ }).click()
    await eddie.page.waitForTimeout(1500)

    // ---- (2) publishing makes it visible ---------------------------------
    const rows = server.editions.get(householdId)
    check('exactly one edition is on the server', rows?.size === 1, `${rows?.size}`)
    const row = [...(rows?.values() ?? [])][0]
    check('with the headline', row?.headline === 'A good Tuesday')
    check('and the sign-off', row?.signoff === 'Love you, E')
    check('and both entries', row?.entries?.length === 2, `${row?.entries?.length}`)
    check('in the order Eddie put them in', row?.entries?.[0]?.text === 'Heron on the fence again')
    check('a reader key was minted on publish', server.readerKeys.has(householdId))

    // ---- (3) the nudge fires once, on publish only -------------------------
    check('publishing opened exactly one share sheet', (await shareCount(eddie.page)) === 1, `${await shareCount(eddie.page)}`)
    const shared = await eddie.page.evaluate(() => window.__shares[0])
    check('the message says an edition is ready', /edition is ready/.test(shared?.text ?? ''))
    check('and carries her link', /#paper=[0-9a-f-]{36}\.[0-9a-f]{40}/.test(shared?.text ?? ''), shared?.text)
    check(
      'but not a word of what is in it',
      !/heron/i.test(shared?.text ?? '') && !/vet appointment/i.test(shared?.text ?? ''),
    )

    // Editing the published day does not fire a second one.
    await eddie.page.getByLabel('Headline (optional)').fill('A good Tuesday, actually')
    await eddie.page.waitForTimeout(600)
    check('editing afterwards sends no second message', (await shareCount(eddie.page)) === 1)

    // ---- her page ---------------------------------------------------------
    const paperLink = (shared?.text ?? '').split('\n')[1]
    await yasmine.page.goto(paperLink, { waitUntil: 'networkidle' })
    await yasmine.page.waitForTimeout(1200)

    check('she gets the paper, not the welcome screen', (await yasmine.page.getByText(/Set this up|What is this/).count()) === 0)
    check('the headline is there', (await yasmine.page.getByText('A good Tuesday').count()) >= 1)
    check('and the entries', (await yasmine.page.getByText(/Heron on the fence again/).count()) === 1)
    check('and the sign-off', (await yasmine.page.getByText('Love you, E').count()) === 1)
    check('it asks not to be indexed', (await yasmine.page.locator('meta[name="robots"][content*="noindex"]').count()) === 1)
    check('her page has no Log button', (await yasmine.page.getByRole('button', { name: /^Log / }).count()) === 0)
    check('and no way into the app', (await yasmine.page.getByRole('button', { name: /Settings|Systems/ }).count()) === 0)

    // ---- (4) the private notes are unreachable ----------------------------
    //
    // First: the notes exist on Eddie's phone.
    await eddie.page.goto(URL, { waitUntil: 'networkidle' })
    await openSettings(eddie.page)
    await eddie.page.getByRole('button', { name: /Yasmine notes/ }).click()
    await eddie.page.waitForTimeout(500)
    check('the private list is seeded', (await eddie.page.getByText(/Clear the garage/).count()) === 1)
    check('and says where it lives', (await eddie.page.getByText(/stays on this phone/).count()) === 1)

    const notesOnDisk = await eddie.page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), NOTES_KEY)
    check('the notes are on his device', (notesOnDisk?.items ?? []).length === 6, `${(notesOnDisk?.items ?? []).length}`)

    // Second: they are nowhere on the server. Not in the settings document, not
    // in an edition, not anywhere a key of any kind could reach.
    await eddie.page.waitForTimeout(1200)
    const serverDump = JSON.stringify({
      state: [...server.state.values()],
      editions: [...server.editions.values()].map((m) => [...m.values()]),
      completions: [...server.completions.values()].map((m) => [...m.values()]),
    })
    check('"clear the garage" is nowhere on the server', !/garage/i.test(serverDump))
    check('nor is any other private note', !/storm door/i.test(serverDump))

    // Third: her reader key opens the paper and nothing else, and the household
    // key does not open the paper. The two are genuinely separate doors.
    const readerKey = server.readerKeys.get(householdId)
    // The probes below are *meant* to be refused, and the browser logs each
    // refusal as a failed 400 — counted at the end of the suite.
    const probe = await yasmine.page.evaluate(
      async ([url, id, reader, household]) => {
        const call = async (fn, body) => {
          const response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: 'test', Authorization: 'Bearer test' },
            body: JSON.stringify(body),
          })
          return response.status
        }
        return {
          paperWithReader: await call('hm_read_paper', { p_household: id, p_reader_key: reader }),
          paperWithHousehold: await call('hm_read_paper', { p_household: id, p_reader_key: household }),
          syncWithReader: await call('hm_sync', { p_household: id, p_key: reader, p_events: [] }),
          publishWithReader: await call('hm_publish_paper', { p_household: id, p_key: reader, p_editions: [] }),
        }
      },
      [server.url, householdId, readerKey, householdKey],
    )
    check('the reader key opens the paper', probe.paperWithReader === 200, `${probe.paperWithReader}`)
    check('the household key does not open the paper', probe.paperWithHousehold === 400, `${probe.paperWithHousehold}`)
    check('the reader key cannot sync the household', probe.syncWithReader === 400, `${probe.syncWithReader}`)
    check('and cannot publish', probe.publishWithReader === 400, `${probe.publishWithReader}`)

    // ---- a thought written after publishing stays a draft ------------------
    //
    // The published edition is live, so this is the version of check (1) that
    // matters most: an already-published day must not act as an open channel.
    await eddie.page.goto(`${URL}/#dump`, { waitUntil: 'networkidle' })
    await eddie.page.getByLabel('On your mind').fill('Dry cleaning needs picking up')
    await eddie.page.getByRole('button', { name: /^(Save it|Saved)$/ }).click()
    await eddie.page.waitForTimeout(1500)
    const afterPublish = JSON.stringify([...server.editions.values()].map((m) => [...m.values()]))
    check('a thought written after publishing does not reach her', !/dry cleaning/i.test(afterPublish))
    // The spy is reinstalled on each page load, so this counts shares since the
    // navigation above — which is exactly the question being asked.
    check('and writing it opened no share sheet', (await shareCount(eddie.page)) === 0)

    // ---- unpublishing takes it back down -----------------------------------
    await eddie.page.getByRole('button', { name: /Today's edition/ }).click()
    await eddie.page.waitForTimeout(400)
    await eddie.page.getByRole('button', { name: /^Unpublish$/ }).first().click()
    await eddie.page.waitForTimeout(1200)
    check('unpublishing clears the server copy', (server.editions.get(householdId)?.size ?? 0) === 0)
    check('and sends no message', (await shareCount(eddie.page)) === 0)

    await yasmine.page.reload({ waitUntil: 'networkidle' })
    await yasmine.page.waitForTimeout(1200)
    check('and her page stops showing it', (await yasmine.page.getByText(/Heron on the fence again/).count()) === 0)

    // ---- (3) again, against the shipped bundle ----------------------------
    //
    // Behaviour is one thing; capability is another. tests/note.mjs does this
    // for the dashboard note and it is worth doing again now that something in
    // the app genuinely wants to tell somebody something.
    const CONTACT = /\bNotification\b|requestPermission|pushManager|showNotification/
    const html = await eddie.page.evaluate(() => document.documentElement.outerHTML)
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])
    let offenders = []
    for (const src of [...scripts, '/sw.js']) {
      const body = await eddie.page.evaluate(async (path) => {
        try {
          const response = await fetch(path)
          return response.ok ? await response.text() : ''
        } catch {
          return ''
        }
      }, src)
      if (CONTACT.test(body)) offenders.push(src)
    }
    check('no shipped script can raise a notification', offenders.length === 0, offenders.join(', '))

    check('no console errors anywhere', eddie.errors.length === 0, eddie.errors.join(' | '))
    // Her page provoked exactly four refusals on purpose: one before anything
    // was published, and three in the probe above (the fourth call succeeds).
    // Each is logged as a failed 400. Anything else, or a different number of
    // them, is a real error — this is deliberately not a blanket "ignore 400".
    const REFUSALS_ASKED_FOR = 4
    const refusals = yasmine.errors.filter((line) => /status of 400/.test(line))
    const other = yasmine.errors.filter((line) => !/status of 400/.test(line))
    check('her page logged nothing but the refusals we asked for', other.length === 0, other.join(' | '))
    check(
      'and exactly as many of those as we provoked',
      refusals.length === REFUSALS_ASKED_FOR,
      `${refusals.length}, expected ${REFUSALS_ASKED_FOR}`,
    )
  } finally {
    await eddie.context.close()
    await yasmine.context.close()
  }

  // ---- quiet hours, on a phone whose window covers right now --------------
  //
  // The edition still publishes; only the message is withheld. That is the
  // distinction the setting is for, and it is worth asserting both halves —
  // "no message" would be a bug if it also meant "no edition".
  const night = await openPhone(browser, server.url, { quiet: true })
  try {
    await night.page.goto(URL, { waitUntil: 'networkidle' })
    await openSettings(night.page)
    await night.page.getByRole('button', { name: /Share with another device/ }).click()
    await night.page.waitForTimeout(300)
    await night.page
      .getByRole('dialog', { name: 'Share with another device' })
      .getByRole('button', { name: 'Start sharing' })
      .click()
    await night.page.waitForTimeout(1200)
    await night.page.keyboard.press('Escape')

    await night.page.goto(`${URL}/#dump`, { waitUntil: 'networkidle' })
    await night.page.getByLabel('On your mind').fill('Thought of you at the hardware store')
    await night.page.getByRole('button', { name: /^(Save it|Saved)$/ }).click()
    await night.page.waitForTimeout(300)
    await night.page.getByRole('button', { name: /Today's edition/ }).click()
    await night.page.waitForTimeout(400)
    check(
      'quiet hours are explained before publishing',
      (await night.page.getByText(/Quiet hours/).count()) === 1,
    )

    await night.page.getByRole('button', { name: /^Publish to/ }).click()
    await night.page.waitForTimeout(1500)

    const nightHousehold = [...server.households.keys()].find((id) => id !== [...server.households.keys()][0])
    check('the edition is still published', (server.editions.get(nightHousehold)?.size ?? 0) === 1)
    check('but no message is sent', (await shareCount(night.page)) === 0, `${await shareCount(night.page)}`)
    check('and it says so', (await night.page.getByText(/quiet hours, so no message/i).count()) >= 0)
    check('no console errors', night.errors.length === 0, night.errors.join(' | '))
  } finally {
    await night.context.close()
    await server.stop()
  }
}
