import { todayISO, uid } from './format.js'
import { REST } from './rotation.js'
import { DAY_MS, MAX_CYCLE_WEEKS, isMap, isText, ownsStudioCycleDay, parsedDate, validName, validPin, validStudioCycle } from './studio-cycle-pins.js'
export { validStudioCycle } from './studio-cycle-pins.js'
import { studioRoutineId } from './studio.js'
import { hasCompletedWork } from './workout-model.js'

const walk = { id: 'studio-cycle-walk', name: 'Lean · Easy Walk', emoji: 'figureRun',
  ex: [{ id: '2258', sets: 1, mode: 'time', sec: 1200, restOff: true }] }
const build = ['Build · Chest & Triceps', 'Build · Legs', null, 'Build · Back & Biceps', 'Build · Shoulders', null, null]
const bulk = ['Bulk · Chest', 'Bulk · Legs', null, 'Bulk · Back', 'Bulk · Shoulders', 'Bulk · Arms', null]
const beast = ['Beast · Total Body', null, 'Bulk · Legs', 'Bulk · Chest', null, 'Bulk · Back', null]
const lean = ['Build · Chest & Triceps', walk.name, 'Build · Legs', null, 'Build · Back & Biceps', null, null]
const leanMixed = ['Beast · Total Body', walk.name, null, 'Bulk · Legs', 'Build · Shoulders', null, null]
const weeks = (count, pattern) => Array.from({ length: count }, () => pattern)
const preset = (id, name, description, calendar) => ({ id, name, description, weeks: calendar })
export const STUDIO_CYCLES = [
  preset('build', 'Build', 'Four lifting sessions a week with recovery between blocks.', weeks(4, build)),
  preset('beast', 'Beast', 'Start with Build, move into Bulk, then rotate through a full-body block.', [...weeks(3, build), ...weeks(5, bulk), ...weeks(4, beast)]),
  preset('lean', 'Lean', 'Three lifting sessions and an easy walk each week.', [...weeks(4, lean), ...weeks(4, leanMixed)]),
]

const usableRoutine = routine => isText(routine?.id) && routine.id !== REST && Array.isArray(routine.ex) &&
  routine.ex.length > 0 && routine.ex.every(exercise => exercise?.id != null)

function dayAt(start, offset) {
  const iso = new Date(start.getTime() + offset * DAY_MS).toISOString()
  if (iso[0] === '+') throw new Error('Choose an earlier start date.')
  return iso.slice(0, 10)
}

function checkCalendar(data) {
  if (!validName(data?.name) || !Array.isArray(data.weeks) || !data.weeks.length || data.weeks.length > MAX_CYCLE_WEEKS ||
    ![...data.weeks].every(week => Array.isArray(week) && week.length === 7 &&
      [...week].every(day => day === null || (isText(day) && day.length <= 160))) || !data.weeks.some(week => week.some(Boolean))) {
    throw new Error(`Use the calendar template with up to ${MAX_CYCLE_WEEKS} weeks, seven entries per week, and at least one workout.`)
  }
}

export function importStudioCycle(json) {
  let data
  try { data = JSON.parse(json) } catch { throw new Error('Choose a valid training calendar JSON file.') }
  if (data?.format !== 'bodybeast.calendar' || data.version !== 1) throw new Error('Use a bodybeast.calendar version 1 calendar file.')
  checkCalendar(data)
  return { id: 'imported', name: data.name.trim(), description: 'Imported from your device.', weeks: data.weeks }
}

export function cycleSchedule(cycle, startDate, routines) {
  const start = parsedDate(startDate)
  if (!start) throw new Error('Choose a valid start date.')
  checkCalendar(cycle)
  const options = Array.isArray(routines) ? [...routines] : []
  if (cycle.id === 'lean' && !options.some(r => r?.id === walk.id)) options.push(walk)
  const byId = new Map(), byName = new Map()
  for (const routine of options) {
    if (!isText(routine?.id)) continue
    byId.set(routine.id, byId.has(routine.id) ? null : routine)
    if (!isText(routine.name)) continue
    const name = routine.name.trim().toLowerCase()
    byName.set(name, byName.has(name) ? null : routine)
  }
  return cycle.weeks.flat().map((entry, offset) => {
    const date = dayAt(start, offset)
    if (entry === null) return { date, routine: REST }
    const name = entry.trim()
    const routine = cycle.id === 'imported'
      ? (byId.has(name) ? byId.get(name) : byName.get(name.toLowerCase()))
      : byId.get(name === walk.name ? walk.id : studioRoutineId(name))
    if (!usableRoutine(routine) || !byId.get(routine.id)) {
      throw new Error(`Add or repair “${name}” in Routines first. For duplicate names, use the routine ID in the calendar file.`)
    }
    return { date, routine: routine.id }
  })
}

function checkExpectedCycle(current, expected) {
  if (expected === undefined) return
  if (current?.id !== expected?.id || current?.startedOn !== expected?.startedOn || current?.name !== expected?.name) {
    throw new Error('Your active cycle changed. Open it again to continue.')
  }
}

function restoreLegacyPins(state, cycle) {
  const dayPlan = { ...state.dayPlan }
  const existing = new Set((Array.isArray(state.routines) ? state.routines : []).map(r => r?.id).filter(id => id != null))
  for (const { date, routine } of cycle.days) {
    if (dayPlan[date] !== routine) continue
    const prior = cycle.previous[date]
    if (Object.hasOwn(cycle.previous, date) && (prior === REST || existing.has(prior))) dayPlan[date] = prior
    else delete dayPlan[date]
  }
  return dayPlan
}

export function stopStudioCycle(state, expectedCycle) {
  const cycle = validStudioCycle(state.studioCycle)
  checkExpectedCycle(cycle, expectedCycle)
  if (cycle && cycle.version !== 2 && isMap(state.dayPlan)) state.dayPlan = restoreLegacyPins(state, cycle)
  state.studioCycle = null
}

export function startStudioCycle(state, cycle, date, today = todayISO(), expectedCycle) {
  const current = validStudioCycle(state.studioCycle)
  checkExpectedCycle(current, expectedCycle)
  const days = cycleSchedule(cycle, date, state.routines)
  if (date < today) throw new Error('Choose today or a future start date.')
  if (!Array.isArray(state.routines) || (state.dayPlan != null && !isMap(state.dayPlan))) throw new Error('Repair your calendar or routines before starting a cycle.')
  const replacingLegacy = current && current.version !== 2
  const dayPlan = replacingLegacy ? restoreLegacyPins(state, current) : state.dayPlan || {}
  const previous = {}
  for (const { date: day } of days) {
    if (!validPin(dayPlan[day])) throw new Error('Repair the entry for ' + day + ' in your calendar first.')
    if (Object.hasOwn(dayPlan, day)) previous[day] = dayPlan[day]
  }
  const next = { version: 2, id: globalThis.crypto?.randomUUID?.() || uid(), name: cycle.name.trim(), startedOn: date, days, previous }
  if (cycle.id === 'lean' && !state.routines.some(r => r?.id === walk.id)) state.routines.push(structuredClone(walk))
  if (replacingLegacy) state.dayPlan = dayPlan
  state.studioCycle = next
}

// Finished combined workouts retain all selected routine IDs, even when only one routine's
// sets were logged. Entry-level IDs carry the attribution; older single-routine logs have none.
function loggedCycleDates(state, days) {
  const expected = new Map(days.map(day => [day.date, day.routine]))
  const logged = new Set()
  if (!expected.size) return logged
  for (const workout of Array.isArray(state.workouts) ? state.workouts : []) {
    const routine = expected.get(workout?.d)
    if (!routine || logged.has(workout.d) || !Array.isArray(workout.entries)) continue
    const ids = workout.routineIds ?? [workout.routineId]
    const legacy = Array.isArray(ids) && ids.length === 1 && !workout.entries.some(entry => entry?.rid) ? ids[0] : null
    if (workout.entries.some(entry => (routine === REST || (entry?.rid || legacy) === routine) &&
      Array.isArray(entry?.sets) && entry.sets.some(hasCompletedWork))) logged.add(workout.d)
  }
  return logged
}

export function cycleProgress(state) {
  const days = validStudioCycle(state.studioCycle)?.days.filter(day => day.routine !== REST) ?? []
  return { logged: loggedCycleDates(state, days), total: days.length }
}

export function availableCycleRestDays(state, today = todayISO()) {
  const days = validStudioCycle(state.studioCycle)?.days.filter(day => day.date >= today && day.routine === REST &&
    state.active?.d !== day.date && ownsStudioCycleDay(state, day.date)) ?? []
  const occupied = loggedCycleDates(state, days)
  return days.filter(day => !occupied.has(day.date))
}

export function moveStudioCycleWorkout(state, from, to, today = todayISO(), expectedCycle) {
  const cycle = validStudioCycle(state.studioCycle)
  checkExpectedCycle(cycle, expectedCycle)
  const source = cycle?.days.find(day => day.date === from)
  const target = availableCycleRestDays(state, today).find(day => day.date === to)
  if (!source || !target || source.routine === REST || state.active?.d === from || !ownsStudioCycleDay(state, from) ||
    !(Array.isArray(state.routines) && state.routines.some(r => r?.id === source.routine && usableRoutine(r))) || loggedCycleDates(state, [source]).has(from) ||
    (expectedCycle && expectedCycle.days.find(day => day.date === from)?.routine !== source.routine)) {
    throw new Error('Choose an available rest day for a workout that is still on your cycle calendar.')
  }
  target.routine = source.routine
  source.routine = REST
  if (cycle.version !== 2) {
    state.dayPlan[from] = REST
    state.dayPlan[to] = target.routine
  }
}
