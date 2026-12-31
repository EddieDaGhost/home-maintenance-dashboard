// What's worth doing first, and why.
//
// The hard rule here is the one CLAUDE.md states about `sceneMood()`: **there
// is only ever one definition of "behind"**. This module does not look at a
// schedule, a date or a completion. It takes the status `getTaskState()` already
// worked out and weights it, so the priority list and the task list can never
// disagree about what is waiting. Every grace rule — away, back-from-a-trip, a
// fresh start — is therefore inherited for free, because it was applied before
// anything here ran.
//
// The score is shown, not hidden. Every row carries the components that made it,
// so the answer to "why is that at the top" is on the card rather than in this
// file. A ranking you cannot interrogate is just an opinion with a number on it.
//
// Nothing here scolds. A task that has been waiting a while scores higher; it is
// never called late, missed or behind, and no row is ever red — design rule 2
// holds on this screen exactly as it does everywhere else.

import { STATUS } from './schedule.js'
import { UNITS } from './places.js'

/**
 * The weights, as data.
 *
 * Exported so the screen can explain itself and the logic suite can assert the
 * order without restating the numbers. Tune them here and everything that shows
 * a score follows.
 */
export const WEIGHTS = {
  asked: 40,
  overdue: 30,
  due: 15,
  cold: 25,
  // A task's own points, divided down so a 10-point chore nudges the order
  // rather than deciding it. Effort is a tiebreaker, not a priority.
  pointsDivisor: 2,
}

/** Freezing, in whichever unit the household reads the weather in. */
export function isFreezing(reading) {
  if (!reading) return false
  const low = Number.isFinite(reading.low) ? reading.low : reading.temperature
  if (!Number.isFinite(low)) return false
  return reading.units === UNITS.C ? low <= 1 : low <= 34
}

/**
 * Score one task against its already-computed state.
 *
 * @param {object} task     a composed task
 * @param {object} state    the result of getTaskState() — not recomputed here
 * @param {object} context  { asked, freezing }
 * @returns {{score: number, reasons: Array<{label: string, points: number}>}}
 */
export function scoreTask(task, state, { asked = false, freezing = false } = {}) {
  const reasons = []

  if (asked) reasons.push({ label: 'Yasmine asked for this', points: WEIGHTS.asked })

  if (state?.status === STATUS.OVERDUE) {
    reasons.push({ label: 'Has been waiting a while', points: WEIGHTS.overdue })
  } else if (state?.status === STATUS.DUE) {
    reasons.push({ label: 'Due today', points: WEIGHTS.due })
  }

  // The recurring winter one: the coop water ices up and the flock can't drink.
  // Flagged on the task in src/config/areas.js, not guessed from its name.
  if (freezing && task?.coldSensitive) {
    reasons.push({ label: 'Freezing out — water will ice up', points: WEIGHTS.cold })
  }

  const points = Number.isFinite(task?.points) ? task.points : 1
  const effort = Math.round(points / WEIGHTS.pointsDivisor)
  if (effort > 0) reasons.push({ label: `Worth ${points}`, points: effort })

  return { score: reasons.reduce((total, reason) => total + reason.points, 0), reasons }
}

/**
 * The whole list, highest first.
 *
 * `states` is a map of task id -> the state the caller already computed, which
 * keeps this pure and stops the screen computing every status twice.
 *
 * Only tasks that are actually on the plate appear, plus anything she has asked
 * for — an ask is worth seeing even on a day the schedule is quiet about it.
 * Resting and upcoming tasks are left out: a priority list that includes
 * everything is just the task list again.
 */
export function priorityList({ areas = [], states = {}, askedIds = new Set(), reading = null } = {}) {
  const freezing = isFreezing(reading)
  const rows = []

  for (const area of areas) {
    for (const task of area.tasks ?? []) {
      const state = states[task.id]
      if (!state) continue
      const asked = askedIds.has(task.id)
      const actionable = state.status === STATUS.OVERDUE || state.status === STATUS.DUE
      if (!actionable && !asked) continue

      const { score, reasons } = scoreTask(task, state, { asked, freezing })
      rows.push({ task, area, state, asked, score, reasons })
    }
  }

  // Score first, then the longest-waiting, then a stable fallback on id so two
  // identical scores don't shuffle between renders.
  return rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    const aWait = a.state?.lastDone ?? 0
    const bWait = b.state?.lastDone ?? 0
    if (aWait !== bWait) return aWait - bWait
    return a.task.id < b.task.id ? -1 : 1
  })
}
