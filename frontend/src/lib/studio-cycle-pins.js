export const MAX_CYCLE_WEEKS = 16
export const isMap = value => !!value && typeof value === 'object' && !Array.isArray(value)
export const isText = value => typeof value === 'string' && value.trim().length > 0
export const validName = name => isText(name) && name.length <= 80
export const validPin = value => value == null || isText(value) || Number.isFinite(value)

export function parsedDate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const date = new Date(iso + 'T00:00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso ? date : null
}

export const DAY_MS = 86400000
// v1 wrote its pins into dayPlan; v2 resolves an overlay over the untouched native calendar.
// An incomplete or unrecognised record cannot tell us which native dates it owns.
export function validStudioCycle(cycle) {
  const start = parsedDate(cycle?.startedOn)
  if (!start || !validName(cycle.name) || !isMap(cycle.previous) || !Array.isArray(cycle.days) ||
    !cycle.days.length || cycle.days.length % 7 || cycle.days.length > MAX_CYCLE_WEEKS * 7 ||
    (cycle.version != null && cycle.version !== 1 && cycle.version !== 2) ||
    (cycle.version === 2 && !isText(cycle.id))) return null
  if (![...cycle.days].every((day, i) => isText(day?.routine) && parsedDate(day.date)?.getTime() === start.getTime() + i * DAY_MS) ||
    !cycle.days.some(day => day.routine !== 'rest')) return null
  const dates = new Set(cycle.days.map(day => day.date))
  if (!Object.entries(cycle.previous).every(([date, pin]) => dates.has(date) && validPin(pin))) return null
  if (cycle.skipped != null && (!Array.isArray(cycle.skipped) || cycle.skipped.length > dates.size ||
    !cycle.skipped.every(date => dates.has(date)))) return null
  return cycle
}

// The dated overlay is one persisted record, so two tab edits cannot leave behind orphan pins.
export function studioCycleRoutineFor(state, date) {
  const cycle = state.studioCycle
  if (!Array.isArray(cycle?.days) || !isMap(cycle.previous) || (cycle.version != null && cycle.version !== 1 && cycle.version !== 2)) return
  const entry = cycle.days.find(day => day?.date === date)
  if (typeof entry?.routine !== 'string') return
  const raw = state.dayPlan?.[date]
  if (cycle.version === 2) {
    if (Array.isArray(cycle.skipped) && cycle.skipped.includes(date)) return
    const baseline = Object.hasOwn(cycle.previous, date) ? cycle.previous[date] : undefined
    if (raw === baseline) return entry.routine
  } else if (raw === entry.routine) return raw
}

export const ownsStudioCycleDay = (state, date) => studioCycleRoutineFor(state, date) !== undefined
export const scheduledOverride = (state, date) => studioCycleRoutineFor(state, date) ?? state.dayPlan?.[date]

export function cycleWeekDates(state, week) {
  if (!Array.isArray(state.studioCycle?.days)) return []
  const start = parsedDate(week)
  if (!start) return []
  const dates = Array.from({ length: 7 }, (_, i) => new Date(+start + DAY_MS * i).toISOString().slice(0, 10))
  return dates.some(date => ownsStudioCycleDay(state, date)) ? dates : []
}

export const studioCycleInWeek = (state, week) => cycleWeekDates(state, week).length > 0

export function setCycleCalendarOverride(state, date) {
  const cycle = state.studioCycle
  if (cycle?.version === 2 && ownsStudioCycleDay(state, date)) cycle.skipped = [...(cycle.skipped ?? []), date]
}
