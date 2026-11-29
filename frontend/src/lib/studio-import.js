import { studioExerciseId } from './studio.js'
import { isoOf } from './format.js'
import { workoutVolume } from './history.js'
import { syncSideAggregate } from './workout-model.js'
import { convertWeight } from './units.js'

const workoutKey = 'exercise-study.workouts.v1'
const supportedUnit = unit => unit === 'kg' || unit === 'lb'
const timestamp = value => Number.isFinite(value) && value > 0 && Number.isFinite(new Date(value).getTime())

export function prepareStudioHistory(backup, S) {
  if (backup?.format !== 'training-studio.profile' || backup.version !== 1) throw new Error('Choose a Training Studio profile backup.')
  const old = backup.data?.[workoutKey]
  if (!old) return []
  if (!Array.isArray(old.history)) throw new Error('This backup does not contain a valid workout history.')
  return old.history.map(run => {
    if (!run || typeof run.id !== 'string' || typeof run.name !== 'string' || !timestamp(run.started) ||
      !timestamp(run.finished) || run.finished < run.started || !Array.isArray(run.entries)) throw new Error('Invalid workout in backup.')
    const entries = run.entries.filter(e => !e?.skipped).map(e => {
      if (!e || typeof e.exercise !== 'string' || !e.exercise.trim() || !['reps', 'sec'].includes(e.measure) ||
        !supportedUnit(e.unit)) throw new Error('Invalid exercise in backup.')
      const timed = e.measure === 'sec', at = timestamp(e.loggedAt) ? e.loggedAt : run.finished
      const note = [e.substitute && typeof e.substitute === 'string' ? 'Substitute: ' + e.substitute : '',
        typeof e.note === 'string' ? e.note : ''].filter(Boolean).join(' · ')
      const part = p => {
        const missingLoad = p?.load === '' || p?.load == null
        const load = missingLoad ? 0 : Number(p.load)
        if (!p || !Number.isInteger(p.amount) || p.amount < 0 || !Number.isFinite(load) || load < 0) throw new Error('Invalid set in backup.')
        const w = convertWeight(load, e.unit, S.unit)
        return { w, [timed ? 'sec' : 'r']: p.amount, done: true, at }
      }
      const sets = e.sides ? (timed ? [{ ...part(e.sides.left), side: 'L' }, { ...part(e.sides.right), side: 'R' }]
        : [syncSideAggregate({ at, sides: { L: part(e.sides.left), R: part(e.sides.right) } })]) : [part(e)]
      return { id: studioExerciseId(e.exercise), target: { mode: timed ? 'time' : 'reps', ...(e.sides ? { side: true } : {}) }, sets, ...(note ? { note } : {}) }
    })
    const workout = { id: 'studio-history:' + run.id, name: run.name, d: isoOf(new Date(run.started)),
      start: run.started, end: run.finished, entries }
    return { ...workout, vol: workoutVolume(workout) }
  }).filter(workout => workout.entries.length)
}

export function appendStudioHistory(S, workouts) {
  const known = new Set(S.workouts.map(w => w.id))
  const exercises = new Set(S.customEx.map(ex => ex.id))
  let added = 0
  for (const workout of workouts) {
    if (known.has(workout.id)) continue
    known.add(workout.id)
    for (const entry of workout.entries) {
      if (exercises.has(entry.id)) continue
      exercises.add(entry.id)
      S.customEx.push({ id: entry.id, n: decodeURIComponent(entry.id.slice(7)), bp: 'full body', eq: '', custom: true })
    }
    S.workouts.push(workout)
    added += 1
  }
  if (added) S.workouts.sort((a, b) => a.start - b.start)
  return added
}

// Legacy Training Studio stored templates as movement/count steps and calendar entries as
// either a template ID or "program:" followed by a built-in workout name.
export function migrateStudioTraining(backup, state) {
  const planner = backup.data?.['exercise-study.planner.v1']
  const byLegacyId = new Map(state.routines.map(r => ['program:' + r.name, r.id]))
  const exercises = new Map(state.customEx.map(e => [e.n, e.id]))
  const perSide = new Set(state.routines.flatMap(r => r.ex.filter(e => e.side).map(e => e.id)))
  for (const t of Array.isArray(planner?.templates) ? planner.templates : []) {
    if (typeof t?.id !== 'string' || !t.id.startsWith('custom:') || typeof t.name !== 'string' || !t.name.trim() ||
      !Array.isArray(t.steps) || !t.steps.length || !t.steps.every(s => exercises.has(s?.exercise) &&
        Number.isInteger(s.count) && s.count >= 1 && s.count <= 50 && Number.isInteger(s.target) &&
        s.target >= 1 && s.target <= 3600 && ['sec', 'reps'].includes(s.unit) &&
        Number.isInteger(s.rest) && s.rest >= 0 && s.rest <= 3600)) continue
    const id = 'studio-legacy:' + t.id
    byLegacyId.set(t.id, id)
    if (state.routines.some(r => r.id === id)) continue
    const ex = t.steps.map(s => {
      const movement = exercises.get(s.exercise), side = perSide.has(movement)
      return { id: movement, sets: s.count, ...(s.unit === 'sec' ? { mode: 'time', sec: s.target } :
        { mode: 'reps', reps: s.target * (side ? 2 : 1) }), ...(side ? { side: true } : {}),
        ...(s.rest ? { restSec: s.rest } : { restOff: true }), prog: 'off' }
    })
    state.routines.push({ id, name: t.name, emoji: 'dumbbell', ex })
  }
  for (const [day, key] of Object.entries(planner?.calendar || {})) {
    const date = new Date(day + 'T12:00:00')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+date) || isoOf(date) !== day || Object.hasOwn(state.dayPlan, day)) continue
    const id = key === 'rest' ? key : byLegacyId.get(key)
    if (id) state.dayPlan[day] = id
  }
  const legacy = backup.data?.[workoutKey]
  if (!Array.isArray(legacy?.history)) return
  const moved = []
  for (const run of legacy.history) {
    try {
      const [workout] = prepareStudioHistory({ ...backup, data: { [workoutKey]: { history: [run] } } }, state)
      if (!workout) continue
      const routine = state.routines.find(r => r.name === workout.name)
      if (routine) workout.routineIds = [routine.id]
      moved.push(workout)
    } catch { /* An unreadable run stays in the original app. The other runs can still migrate. */ }
  }
  appendStudioHistory(state, moved)
}
