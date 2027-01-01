// The Daily Dump — the categories a thought can be filed under, and the words
// around them.
//
// Categories are a convenience, never a requirement: capture has to work in
// under ten seconds, and a chip you *have* to pick is a step in the way of that.
// Everything lands as a Thought unless you say otherwise.
//
// Ids are permanent for the same reason task ids are: an entry records the
// category it was filed under, so renaming an id would orphan every entry that
// used it. The label is the display layer — change that freely.

export const DEFAULT_CATEGORY = 'thought'

export const CATEGORIES = [
  { id: 'thought', label: 'Thought', hint: 'Anything on your mind.' },
  { id: 'appreciation', label: 'Appreciation', hint: 'Something she did.' },
  { id: 'idea', label: 'Idea', hint: 'A thing we could do.' },
  { id: 'ask', label: 'Ask', hint: 'Something you need.' },
  { id: 'funny', label: 'Funny', hint: 'Made you laugh.' },
  { id: 'wedding', label: 'Wedding', hint: 'The big day.' },
  { id: 'house', label: 'House', hint: 'Bricks and mortar.' },
]

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id)

export function categoryLabel(id) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? 'Thought'
}

export function isCategory(id) {
  return CATEGORY_IDS.includes(id)
}

/**
 * The message that goes with the link.
 *
 * Deliberately says nothing about what's *in* the edition — the whole point is
 * that she opens the paper to find out, and a preview in a lock-screen message
 * would give the day away.
 */
export const NUDGE_TEXT = "Today's edition is ready ❤️"

/** What the paper calls itself. One per theme, like every other label. */
export const PAPER_NAMES = {
  home: 'The Daily Dump',
  starship: 'The Daily Dispatch',
  cats: 'The Daily Mew',
}

export function paperName(themeId) {
  return PAPER_NAMES[themeId] ?? PAPER_NAMES.home
}
