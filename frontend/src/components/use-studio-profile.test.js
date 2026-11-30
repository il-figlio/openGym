// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const look = () => ({
  format: 'bodybeast.look',
  version: 1,
  form: 'explorer',
  accent: '#62b4eb',
  outfit: 'Classic',
  gear: { head: 'Beacon crown', shoulders: 'None', wrists: 'None', back: 'Signal pack' },
  matchAppAccent: true,
})

async function openTab(id) {
  sessionStorage.setItem('exercise-study.last-profile.v1', id)
  vi.resetModules()
  return {
    studio: await import('../lib/studio.js'),
    looks: await import('./use-studio-profile.js'),
  }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubEnv('VITE_STUDIO', '1')
  vi.spyOn(window.location, 'reload').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it('limits saved looks, validates names, and preserves newer records through edits', async () => {
  const { looks } = await openTab('original')
  const future = { id: 'future-client', name: 'Future look', look: { ...look(), version: 2 } }
  const avatar = { savedLooks: [future] }
  expect(looks.readStudioSavedLooks(avatar)).toEqual([])
  expect(() => looks.addStudioSavedLook(avatar, ' ', look())).toThrow('Enter a look name')
  expect(() => looks.addStudioSavedLook(avatar, ' future look ', look())).toThrow('already in use')

  for (let n = 1; n <= looks.MAX_SAVED_LOOKS; n++)
    avatar.savedLooks = looks.addStudioSavedLook(avatar, ` Look ${n} `, look())
  expect(() => looks.addStudioSavedLook(avatar, 'Another', look())).toThrow('make room')
  const [first, second] = looks.readStudioSavedLooks(avatar)
  expect(first.name).toBe('Look 1')
  expect(() => looks.editStudioSavedLook(avatar, first.id, second.name.toUpperCase())).toThrow('already in use')
  avatar.savedLooks = looks.editStudioSavedLook(avatar, first.id, 'Training day')
  expect(looks.readStudioSavedLooks(avatar)[0]).toEqual({ ...first, name: 'Training day' })
  avatar.savedLooks = looks.editStudioSavedLook(avatar, first.id)
  expect(looks.readStudioSavedLooks(avatar)).toHaveLength(looks.MAX_SAVED_LOOKS - 1)
  expect(avatar.savedLooks[0]).toBe(future)
})

it('checks current gear and outfit access before applying a saved or imported look', async () => {
  const { looks } = await openTab('original')
  const wanted = { ...look(), form: 'revenant', outfit: 'Midnight', gear: { head: 'Rift visor', wrists: 'Pulse cuffs' } }
  const identity = { gear: look().gear, outfit: 'Classic' }
  const { appearance, locked } = looks.prepareStudioLook(wanted, { avatar: {}, identity, program: [] })
  expect(appearance).toMatchObject({ form: 'revenant', outfit: 'Classic', gear: { head: 'Beacon crown', wrists: 'Pulse cuffs', back: 'None' } })
  expect(locked).toEqual(['Rift visor', 'Midnight'])

  const avatar = { completions: 3, rewards: { owned: ['rift-visor'] } }
  expect(looks.prepareStudioLook(wanted, { avatar, identity, program: [] })).toMatchObject({
    appearance: { outfit: 'Midnight', gear: { head: 'Rift visor', wrists: 'Pulse cuffs' } }, locked: [],
  })
})

it('keeps looks scoped to the profile on reload and includes them in a restored backup', async () => {
  const original = await openTab('original')
  const save = original.looks.addStudioSavedLook({}, 'Workout', look())
  await original.studio.withStudioWallet(() => original.studio.updateStudioAvatar({ savedLooks: save }))
  const reopened = await openTab('original')
  expect(reopened.looks.readStudioSavedLooks(reopened.studio.studioAvatar())).toEqual(save)

  reopened.studio.createStudioProfile({ name: 'Another profile' })
  const other = await openTab(JSON.parse(localStorage.getItem('exercise-study.last-profile.v1')))
  expect(other.looks.readStudioSavedLooks(other.studio.studioAvatar())).toEqual([])

  const backup = original.studio.parseStudioBackup(JSON.stringify(original.studio.studioProfileBackup()))
  other.studio.createStudioProfile(backup.profile, backup.data)
  const restored = await openTab(JSON.parse(localStorage.getItem('exercise-study.last-profile.v1')))
  expect(restored.looks.readStudioSavedLooks(restored.studio.studioAvatar())).toEqual(save)
})
