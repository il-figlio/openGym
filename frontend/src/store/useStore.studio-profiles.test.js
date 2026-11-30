// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import rawProgram from '../../studio-source/program.json'

const profilePref = 'exercise-study.last-profile.v1'
const directoryKey = 'exercise-study.profiles.v1'
const legacyWorkouts = 'exercise-study.workouts.v1'
const legacyPlanner = 'exercise-study.planner.v1'
const originalWorkout = { id: 'earlier', d: '2026-05-03', start: 1, end: 2, entries: [] }
const legacyRun = { id: 'legacy', name: rawProgram[0].name, started: 1710000000000, finished: 1710000001000,
  entries: [{ exercise: rawProgram[0].sets[0].exercise, measure: 'reps', unit: 'lb', amount: 5, load: 20 }] }
const clone = v => JSON.parse(JSON.stringify(v))
const put = (key, value) => localStorage.setItem(key, JSON.stringify(value))
const rawState = (id = 'original') => JSON.parse(localStorage.getItem('gym_state_v1' + (id === 'original' ? '' : '@' + id)))
async function openTab(id) {
  sessionStorage.clear()
  if (id) sessionStorage.setItem(profilePref, id)
  vi.resetModules()
  const studio = await import('../lib/studio.js')
  const { useStore } = await import('./useStore.js')
  await useStore.getState().boot()
  return { studio, store: useStore.getState, state: () => useStore.getState().S }
}
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.stubEnv('VITE_STUDIO', '1')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(rawProgram), { status: 200 })))
  vi.spyOn(window.location, 'reload').mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it('keeps originals, other tabs, active sessions, plans, rewards and full profile backups separate', async () => {
  put('gym_state_v1', { workouts: [originalWorkout], routines: [], customEx: [], dayPlan: { '2026-05-04': 'rest' } })
  const original = await openTab('original')
  original.store().update(s => { s.active = { id: 'in-progress', entries: [] } })
  original.studio.updateStudioAvatar({ completions: 3 })
  original.studio.createStudioProfile({ name: 'Taylor' })
  expect(window.location.reload).toHaveBeenCalled()
  const otherId = JSON.parse(localStorage.getItem(profilePref))
  const other = await openTab(otherId)
  expect(other.state().routines).toHaveLength(13)
  expect(other.state().workouts).toHaveLength(0)
  expect(other.state().active).toBeNull()
  expect(other.studio.studioAvatar()).toEqual({})
  other.store().update(s => { s.dayPlan['2099-01-05'] = 'rest' })
  original.store().update(s => { s.restSec = 93 })
  expect(original.studio.studioProfile().id).toBe('original')
  expect(original.studio.studioAvatar().completions).toBe(3)
  expect(rawState().active.id).toBe('in-progress')
  expect(rawState().dayPlan['2099-01-05']).toBeUndefined()
  expect(rawState(otherId).workouts).toHaveLength(0)
  expect(rawState(otherId).restSec).not.toBe(93)
  const exported = original.studio.parseStudioBackup(JSON.stringify(original.studio.studioProfileBackup(original.state())))
  other.studio.createStudioProfile(exported.profile, exported.data, exported.training)
  const restored = await openTab()
  expect(restored.studio.studioProfile().id).not.toBe('original')
  expect(restored.state().workouts).toEqual([originalWorkout])
  expect(restored.studio.studioAvatar().completions).toBe(3)
  expect(restored.state().active.id).toBe('in-progress')
  expect((await openTab(otherId)).state().dayPlan['2099-01-05']).toBe('rest')
})

it('migrates valid legacy workouts, custom templates and calendar per profile once', async () => {
  put(directoryKey, [{id:'original',name:'Original'}, {id:'second',name:'Second'}])
  put(legacyWorkouts + '@second', { history: [legacyRun, { id: 'unreadable' }], active: { id: 'old-session' } })
  put(legacyPlanner + '@second', { templates: [{ id: 'custom:123', name: 'My workout',
    steps: [{ exercise: rawProgram[0].sets[0].exercise, count: 3, target: 9, unit: 'reps', rest: 90 }] }],
    calendar: { '2026-12-02': 'custom:123', '2026-12-03': 'program:' + rawProgram[0].name, '2026-12-04': 'rest' } })
  const first = await openTab('original')
  expect(first.state().workouts).toHaveLength(0)
  const second = await openTab('second')
  expect(second.state().workouts.map(w => w.id)).toEqual(['studio-history:legacy'])
  expect(second.state().routines).toHaveLength(14)
  const before = clone(second.state().dayPlan)
  expect(before['2026-12-02']).toBe('studio-legacy:custom:123')
  expect(before['2026-12-03']).toBe(second.studio.studioRoutineId(rawProgram[0].name))
  expect(before['2026-12-04']).toBe('rest')
  second.store().update(s => { s.workouts = []; delete s.dayPlan['2026-12-04'] })
  expect((await openTab('second')).state().workouts).toHaveLength(0)
  expect(rawState('second').dayPlan['2026-12-04']).toBeUndefined()
  expect(JSON.parse(localStorage.getItem(legacyWorkouts + '@second')).active.id).toBe('old-session')
})

it('preserves new gear through a pre-v1 tab crediting a workout on the same profile', async () => {
  const { studio } = await openTab('original')
  studio.updateStudioAvatar({ rewards: { points: 50, owned: ['rift-visor', 'tempo-wraps'] } })
  // Pre-v1 recognizes Rift visor, filters out Tempo wraps, and merges its wallet into the avatar.
  const avatar = studio.studioAvatar()
  put(studio.studioAvatarKey(), { ...avatar, rewards: { points: 70, owned: ['rift-visor'] } })
  await studio.setStudioGear('wrists', 'Tempo wraps')
  expect(studio.studioAvatar().gear.wrists).toBe('Tempo wraps')
  await studio.creditStudioWorkout('finished-after-upgrade', 'Build', '2026-11-30')
  expect(studio.studioAvatar().rewards.owned).toEqual(['rift-visor', 'tempo-wraps'])
  expect(studio.studioAvatar().rewards.points).toBe(90)
})

it('drops unreadable cycle metadata at boot or restore while retaining calendar overrides', async () => {
  put('gym_state_v1', { routines: [], workouts: [], dayPlan: { '2099-05-28': 'rest' }, studioCycle: {} })
  const tab = await openTab('original')
  expect(tab.state().studioCycle).toBeNull()
  expect(tab.state().dayPlan['2099-05-28']).toBe('rest')
  tab.store().importBackup({ ...clone(tab.state()), studioCycle: { days: 'damaged' } })
  expect(rawState().studioCycle).toBeNull()
  expect(rawState().dayPlan['2099-05-28']).toBe('rest')
})

it('joins two concurrent same-profile starts without leaving dated pins after end', async () => {
  const first = await openTab('original'), second = await openTab('original')
  const { STUDIO_CYCLES, startStudioCycle, stopStudioCycle } = await import('../lib/studio-cycles.js')
  const before = clone(first.state().dayPlan)
  first.store().update(s => startStudioCycle(s, STUDIO_CYCLES[0], '2099-01-01', '2099-01-01'))
  second.store().update(s => startStudioCycle(s, STUDIO_CYCLES[1], '2099-03-01', '2099-01-01'))
  expect(second.state().studioCycle.version).toBe(2)
  expect(second.state().studioCycle.name).toBe('Beast')
  second.store().update(s => stopStudioCycle(s))
  expect(rawState().dayPlan).toEqual(before)
})
