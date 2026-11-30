import { BODYBEAST_GOLD } from './bodybeast-brand.js'
import { awardTrainingDay, gearAvailable, rewardState } from './studio-rewards.js'

export const STUDIO = import.meta.env?.VITE_STUDIO === '1'
export const STUDIO_SEED = 'gym_studio_program_v1'

export const studioAsset = path => new URL('studio/' + path, document.baseURI)
let programRequest
export function readStudioProgram() {
  if (!programRequest) {
    programRequest = fetch(studioAsset('program.json')).then(response => {
      if (!response.ok) throw new Error('Studio program could not be loaded')
      return response.json()
    }).catch(error => { programRequest = undefined; throw error })
  }
  return programRequest
}
export const studioExerciseId = name => 'studio:' + encodeURIComponent(name)
export const studioRoutineId = name => 'studio-routine:' + encodeURIComponent(name)
export function studioMotionName(ex) {
  if (!STUDIO || typeof ex?.id !== 'string' || !ex.id.startsWith('studio:')) return ''
  try { return decodeURIComponent(ex.id.slice('studio:'.length)) } catch { return '' }
}

const profileDirectory = 'exercise-study.profiles.v1'
const profilePreference = 'exercise-study.last-profile.v1'
const avatarData = 'exercise-study.avatar.v1'
const backupKeys = [avatarData, 'exercise-study.workouts.v1', 'exercise-study.planner.v1']
const defaultProfile = { id: 'original', name: 'My profile', form: 'explorer', accent: '#62b4eb' }
export const studioProfileEvent = 'studio-profile-change'
export const cleanStudioAccent = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null

const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const scopedKey = (key, id) => id === 'original' ? key : `${key}@${id}`
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function preferredProfile() {
  try { return sessionStorage.getItem(profilePreference) || read(profilePreference, 'original') }
  catch { return read(profilePreference, 'original') }
}
export function studioProfiles() {
  const saved = read(profileDirectory, [])
  if (!Array.isArray(saved)) return [defaultProfile]
  const profiles = saved.filter(value => typeof value?.id === 'string' && typeof value.name === 'string')
  return profiles.some(p => p.id === 'original') ? profiles : [defaultProfile, ...profiles]
}
// Bind this page to one local profile until navigation. Another tab can change the
// default for new tabs without redirecting this tab's store or a pending reward.
const preferredAtBoot = STUDIO ? preferredProfile() : 'original'
const tabProfileId = STUDIO && studioProfiles().some(p => p.id === preferredAtBoot) ? preferredAtBoot : 'original'
if (STUDIO) {
  try { sessionStorage.setItem(profilePreference, tabProfileId) } catch { /* this page keeps its binding */ }
}
export const studioStorageKey = key => scopedKey(key, tabProfileId)

export function studioProfile() {
  const preferred = STUDIO ? tabProfileId : preferredProfile()
  const profiles = studioProfiles()
  return { ...defaultProfile, ...(profiles.find(p => p.id === preferred) || (STUDIO ? { id: tabProfileId } : profiles[0])) }
}

export function studioAvatarKey() {
  return scopedKey(avatarData, studioProfile().id)
}

export function studioAvatar() {
  const saved = read(studioAvatarKey(), {})
  return object(saved) ? saved : {}
}

export function studioAppAccent() {
  return studioAvatar().matchAppAccent === false ? null : cleanStudioAccent(studioProfile().accent) || BODYBEAST_GOLD
}

export const noStudioProfileSubscription = () => () => {}
export const noStudioAccent = () => null

export function studioProfileSnapshot() {
  return JSON.stringify([studioProfiles(), studioProfile(), studioAvatar()])
}

export function subscribeStudioProfile(onChange) {
  const listeners = [studioProfileEvent, 'storage']
  listeners.forEach(name => window.addEventListener(name, onChange))
  return () => listeners.forEach(name => window.removeEventListener(name, onChange))
}

function notifyProfile() { window.dispatchEvent(new Event(studioProfileEvent)) }

export function updateStudioAvatar(patch) {
  const avatar = { completions: 0, ...studioAvatar(), ...patch }
  // Pre-v1 clients spread the avatar but filter the nested reward inventory on a wallet write.
  if (patch.rewards) avatar.catalogOwned = rewardState(avatar).owned
  localStorage.setItem(studioAvatarKey(), JSON.stringify(avatar))
  notifyProfile()
}

export async function withStudioWallet(action) {
  const key = studioAvatarKey()
  const apply = () => {
    if (key !== studioAvatarKey()) throw new Error('Your active profile changed. Try again from the Locker.')
    return action(studioAvatar())
  }
  return globalThis.navigator?.locks?.request ? navigator.locks.request(key + ':rewards', apply) : apply()
}

export function setStudioGear(slot, name) {
  return withStudioWallet(avatar => {
    if (!gearAvailable(slot, name, avatar)) throw new Error('Redeem this accessory before equipping it.')
    updateStudioAvatar({ gear: { ...avatar.gear, [slot]: name } })
  })
}

export function selectStudioProfile(id) {
  if (!studioProfiles().some(p => p.id === id)) return
  if (STUDIO && id === tabProfileId) return
  sessionStorage.setItem(profilePreference, id)
  localStorage.setItem(profilePreference, JSON.stringify(id))
  if (!STUDIO) { notifyProfile(); return }
  // Closing an OpenGym sheet rewinds the browser history. That navigation can
  // cancel a reload requested in the same click, leaving the old profile open.
  if (window.history.state?.openGymSheet) {
    const reload = () => window.location.reload()
    const timer = setTimeout(reload, 800)
    window.addEventListener('popstate', () => { clearTimeout(timer); reload() }, { once: true })
  } else window.location.reload()
}

function validName(value) {
  const name = String(value || '').trim()
  if (!name || name.length > 48) throw new Error('Enter a profile name between 1 and 48 characters.')
  return name
}

export function updateStudioProfile(patch) {
  const profile = studioProfile()
  const profiles = studioProfiles()
  if (patch.name !== undefined) {
    patch = { ...patch, name: validName(patch.name) }
    if (profiles.some(p => p.id !== profile.id && p.name.toLowerCase() === patch.name.toLowerCase())) throw new Error('That profile name is already in use.')
  }
  localStorage.setItem(profileDirectory, JSON.stringify(profiles.map(p => p.id === profile.id ? { ...p, ...patch } : p)))
  notifyProfile()
}

export function applyStudioAppearance({ form, accent, outfit, gear, matchAppAccent }) {
  const profile = studioProfile(), avatarKey = studioAvatarKey()
  const previousAvatar = localStorage.getItem(avatarKey)
  const profiles = studioProfiles().map(p => p.id === profile.id ? { ...p, form, accent } : p)
  localStorage.setItem(avatarKey, JSON.stringify({ completions: 0, ...studioAvatar(), outfit, gear, matchAppAccent }))
  try { localStorage.setItem(profileDirectory, JSON.stringify(profiles)) }
  catch (error) {
    if (previousAvatar === null) localStorage.removeItem(avatarKey)
    else localStorage.setItem(avatarKey, previousAvatar)
    throw error
  }
  notifyProfile()
}

export function createStudioProfile(profile, data = null, training = null) {
  const original = validName(profile.name), profiles = studioProfiles()
  const names = new Set(profiles.map(p => p.name.toLowerCase()))
  let name = original
  for (let n = 2; names.has(name.toLowerCase()); n += 1) {
    if (!data) throw new Error('That profile name is already in use.')
    const suffix = ` (${n})`
    name = original.slice(0, 48 - suffix.length) + suffix
  }
  const id = crypto.randomUUID(), written = []
  try {
    for (const key of backupKeys) {
      if (!Object.hasOwn(data || {}, key)) continue
      const target = scopedKey(key, id)
      localStorage.setItem(target, JSON.stringify(data[key]))
      written.push(target)
    }
    if (training) {
      for (const [key, value] of [['gym_state_v1', JSON.stringify(training)], [STUDIO_SEED, '1'], [STUDIO_LEGACY_MIGRATED, '1']]) {
        const target = scopedKey(key, id)
        localStorage.setItem(target, value)
        written.push(target)
      }
    }
    localStorage.setItem(profileDirectory, JSON.stringify([...profiles, { ...defaultProfile, ...profile, id, name }]))
  } catch (error) {
    written.forEach(key => localStorage.removeItem(key))
    throw error
  }
  selectStudioProfile(id)
}

export const STUDIO_LEGACY_MIGRATED = 'gym_studio_legacy_import_v1'

export function studioProfileBackup(training = null) {
  const { id, name, form, accent } = studioProfile()
  const data = {}
  for (const key of backupKeys) {
    const saved = read(scopedKey(key, id), null)
    if (saved) data[key] = saved
  }
  return { format: 'training-studio.profile', version: training ? 2 : 1, profile: { name, form, accent }, data, ...(training ? { training } : {}) }
}

export function parseStudioBackup(text) {
  const backup = JSON.parse(text, (key, value) => {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('Choose a valid Training Studio backup.')
    return value
  })
  if (backup?.format !== 'training-studio.profile' || ![1, 2].includes(backup.version) || !object(backup.data) ||
    (backup.version === 2 && (!object(backup.training) || !Array.isArray(backup.training.routines) || !Array.isArray(backup.training.workouts))) ||
    Object.entries(backup.data).some(([key, value]) => !backupKeys.includes(key) || !object(value))) throw new Error('Choose a Training Studio profile backup.')
  return backup
}

export function creditStudioWorkout(id, name, day) {
  return withStudioWallet(avatar => {
    const earned = Array.isArray(avatar.earned) ? avatar.earned : []
    if (earned.includes(id)) return
    const sessions = Array.isArray(avatar.completedSessions) ? avatar.completedSessions : []
    const completions = Number.isSafeInteger(avatar.completions) && avatar.completions >= 0 ? avatar.completions : 0
    const rewards = awardTrainingDay(avatar, day)
    updateStudioAvatar({ rewards, earned: [...earned, id], completions: completions + 1,
      completedSessions: [...new Set([...sessions, name])] })
    return rewards.points - rewardState(avatar).points
  }).catch(() => { /* Workout history was saved before the wallet was updated. */ })
}
