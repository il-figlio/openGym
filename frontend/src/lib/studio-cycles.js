import { todayISO } from './format.js'
import { setsDone } from './history.js'
import { MAX_WEEKS } from './programmes.js'
import { REST } from './rotation.js'
import { studioRoutineId } from './studio.js'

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

function parsedDate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const date = new Date(iso + 'T00:00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso ? date : null
}

function dayAt(start, offset) {
  const day = new Date(+start)
  day.setUTCDate(day.getUTCDate() + offset)
  const iso = day.toISOString()
  if (iso[0] === '+') throw new Error('Choose an earlier start date.')
  return iso.slice(0, 10)
}

export function importStudioCycle(json) {
  let data
  try { data = JSON.parse(json) } catch { throw new Error('Choose a valid training calendar JSON file.') }
  if (data?.format !== 'bodybeast.calendar' || data.version !== 1 || typeof data.name !== 'string' ||
    !data.name.trim() || data.name.length > 80 || !Array.isArray(data.weeks) || !data.weeks.length ||
    data.weeks.length > MAX_WEEKS || !data.weeks.every(week => Array.isArray(week) && week.length === 7 &&
      week.every(day => day === null || (typeof day === 'string' && day.trim() && day.length <= 160))) ||
    !data.weeks.some(week => week.some(Boolean))) throw new Error(`Use the calendar template with up to ${MAX_WEEKS} weeks, seven entries per week, and at least one workout.`)
  return { id: 'imported', name: data.name.trim(), description: 'Imported from your device.', weeks: data.weeks }
}

export function cycleSchedule(cycle, startDate, routines) {
  const start = parsedDate(startDate)
  if (!start) throw new Error('Choose a valid start date.')
  const options = [...routines]
  if (cycle.id === 'lean' && !options.some(r => r.id === walk.id)) options.push(walk)
  const builtin = cycle.id !== 'imported'
  const byId = new Map(options.map(r => [r.id, r]))
  const byName = new Map()
  for (const routine of options) {
    const name = routine.name.toLowerCase()
    byName.set(name, byName.has(name) ? null : routine)
  }
  return cycle.weeks.flat().map((entry, offset) => {
    const date = dayAt(start, offset)
    if (!entry) return { date, routine: REST }
    const name = entry.trim()
    const routine = builtin ? byId.get(entry === walk.name ? walk.id : studioRoutineId(entry)) : byId.get(name) ?? byName.get(name.toLowerCase())
    if (!routine?.ex?.length) throw new Error(`Add or repair “${name}” in Routines first. For duplicate names, use the routine ID in the calendar file.`)
    return { date, routine: routine.id }
  })
}

export function stopStudioCycle(state) {
  const cycle = state.studioCycle
  if (!cycle) return
  for (const { date, routine } of cycle.days) {
    if (state.dayPlan[date] !== routine) continue
    if (Object.hasOwn(cycle.previous, date)) state.dayPlan[date] = cycle.previous[date]
    else delete state.dayPlan[date]
  }
  state.studioCycle = null
}

export function startStudioCycle(state, cycle, date, today = todayISO()) {
  if (date < today) throw new Error('Choose today or a future start date.')
  const days = cycleSchedule(cycle, date, state.routines)
  if (cycle.id === 'lean' && !state.routines.some(r => r.id === walk.id)) state.routines.push(walk)
  stopStudioCycle(state)
  const previous = {}
  for (const { date: day, routine } of days) {
    if (Object.hasOwn(state.dayPlan, day)) previous[day] = state.dayPlan[day]
    state.dayPlan[day] = routine
  }
  state.studioCycle = { name: cycle.name, startedOn: date, days, previous }
}

export function cycleProgress(state) {
  const days = state.studioCycle?.days ?? []
  const trained = new Map()
  for (const workout of state.workouts) {
    if (!workout.entries?.length || !setsDone(workout)) continue
    const ids = trained.get(workout.d) ?? new Set()
    for (const id of workout.routineIds ?? [workout.routineId]) ids.add(id)
    trained.set(workout.d, ids)
  }
  const logged = new Set(days.filter(day => day.routine !== REST && trained.get(day.date)?.has(day.routine)).map(day => day.date))
  return { logged, total: days.filter(day => day.routine !== REST).length }
}

export function moveStudioCycleWorkout(state, from, to, today = todayISO()) {
  const source = state.studioCycle?.days.find(day => day.date === from)
  const target = state.studioCycle?.days.find(day => day.date === to)
  if (!source || !target || from < today || to < today || source.routine === REST || target.routine !== REST ||
    state.dayPlan[from] !== source.routine || state.dayPlan[to] !== REST || state.active?.d === from || state.active?.d === to ||
    cycleProgress(state).logged.has(from)) throw new Error('Choose an upcoming rest day for a workout that is still on your cycle calendar.')
  target.routine = source.routine
  source.routine = REST
  state.dayPlan[from] = REST
  state.dayPlan[to] = target.routine
}
