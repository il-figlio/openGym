import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { cleanStudioAccent, readStudioProgram, subscribeStudioProfile, studioProfileSnapshot } from '../lib/studio.js'
import { forms, sockets } from '../lib/studio-engine/avatar3d.js'
import { gearAvailable, rewardState } from '../lib/studio-rewards.js'

export const outfits = ['Classic', 'Alpine', 'Clay', 'Midnight', 'Summit']
export const MAX_SAVED_LOOKS = 5
export const MAX_LOOK_NAME = 32
export const characterPalettes = {
  explorer: { label: 'Glacier', color: '#62b4eb' },
  warden: { label: 'Fern', color: '#99c879' },
  paladin: { label: 'Solar', color: '#edaf5b' },
  tidal: { label: 'Tide', color: '#63d6cf' },
  revenant: { label: 'Amethyst', color: '#b89ce4' },
}
export function outfitAvailable(name, avatar, program) {
  if (name === 'Midnight') return avatar.completions >= 3
  if (name !== 'Summit') return outfits.includes(name)
  const done = new Set(Array.isArray(avatar.completedSessions) ? avatar.completedSessions : [])
  return ['Build', 'Bulk'].some(phase => {
    const group = program.filter(r => r.phase === phase)
    return group.length && group.every(r => done.has(r.name))
  })
}

export function makeStudioLook({ form, accent, outfit, gear }, matchAppAccent) {
  return { format: 'bodybeast.look', version: 1, form, accent, outfit, gear: { ...gear }, matchAppAccent }
}

const catalog = Object.entries(sockets)

function validateStudioLook(preset) {
  const color = cleanStudioAccent(preset?.accent)
  if (preset?.format !== 'bodybeast.look' || preset.version !== 1 || !color ||
    !forms.some(form => form.id === preset.form) || !outfits.includes(preset.outfit) ||
    !preset.gear || typeof preset.gear !== 'object' || Array.isArray(preset.gear) ||
    typeof preset.matchAppAccent !== 'boolean') throw new Error('Choose a BodyBeast look file.')
  for (const [slot, name] of Object.entries(preset.gear)) {
    const choices = catalog.find(([key]) => key === slot)?.[1]
    if (!choices || (name !== 'None' && !choices.some(([item]) => item === name))) throw new Error('That look uses gear outside the BodyBeast catalog.')
  }
  return makeStudioLook({ ...preset, accent: color }, preset.matchAppAccent)
}

export function prepareStudioLook(preset, { avatar, identity, program }) {
  const look = validateStudioLook(preset)
  const locked = []
  const gear = Object.fromEntries(catalog.map(([slot]) => {
    const name = look.gear[slot] ?? 'None'
    if (gearAvailable(slot, name, avatar)) return [slot, name]
    locked.push(name)
    return [slot, identity.gear[slot]]
  }))
  const outfit = outfitAvailable(look.outfit, avatar, program) ? look.outfit : identity.outfit
  if (outfit !== look.outfit) locked.push(look.outfit)
  return { appearance: { form: look.form, accent: look.accent, outfit, gear, matchAppAccent: look.matchAppAccent }, locked }
}

const cleanLookName = value => typeof value === 'string' && value.trim().length <= MAX_LOOK_NAME ? value.trim() : ''
const rawSavedLooks = avatar => Array.isArray(avatar?.savedLooks) ? avatar.savedLooks : []

function recognizedSavedLooks(avatar) {
  const looks = []
  for (const [index, entry] of rawSavedLooks(avatar).entries()) {
    if (looks.length === MAX_SAVED_LOOKS) break
    const name = cleanLookName(entry?.name)
    if (!name || typeof entry?.id !== 'string' || !entry.id || entry.id.length > 64 ||
      looks.some(look => look.id === entry.id || look.name.toLowerCase() === name.toLowerCase())) continue
    try {
      looks.push({ index, id: entry.id, name, look: validateStudioLook(entry.look) })
    } catch { /* Skip malformed backup entries while keeping readable saved looks. */ }
  }
  return looks
}

export function readStudioSavedLooks(avatar) {
  return recognizedSavedLooks(avatar).map(({ index, ...look }) => look)
}

function availableLookName(value, looks, editIndex) {
  const name = cleanLookName(value)
  if (!name) throw new Error(`Enter a look name between 1 and ${MAX_LOOK_NAME} characters.`)
  if (looks.some((look, index) => index !== editIndex && cleanLookName(look?.name).toLowerCase() === name.toLowerCase()))
    throw new Error('That look name is already in use.')
  return name
}

export function addStudioSavedLook(avatar, value, look) {
  if (recognizedSavedLooks(avatar).length >= MAX_SAVED_LOOKS) throw new Error('Remove a saved look to make room.')
  const looks = rawSavedLooks(avatar)
  const name = availableLookName(value, looks)
  return [...looks, { id: crypto.randomUUID(), name, look: validateStudioLook(look) }]
}

export function editStudioSavedLook(avatar, id, name) {
  const entry = recognizedSavedLooks(avatar).find(look => look.id === id)
  if (!entry) throw new Error('This saved look is no longer available.')
  // A newer client may have written an appearance we can’t display. Keep its raw record.
  const looks = rawSavedLooks(avatar)
  if (name === undefined) return looks.filter((_, index) => index !== entry.index)
  const nextName = availableLookName(name, looks, entry.index)
  return looks.map((look, index) => index === entry.index ? { ...look, name: nextName } : look)
}

export function studioAppearance(profile, avatar, program) {
  const form = forms.find(form => form.id === profile.form) || forms[0]
  const gear = Object.fromEntries(Object.keys(sockets).map(slot => {
    const legacy = (slot === 'wrists' && avatar.accessory === 'Gold wrist wraps') || (slot === 'shoulders' && avatar.accessory === 'Prism pauldrons')
    const name = avatar.gear?.[slot] ?? (legacy ? avatar.accessory : 'None')
    return [slot, gearAvailable(slot, name, avatar) ? name : 'None']
  }))
  const outfit = outfitAvailable(avatar.outfit, avatar, program) ? avatar.outfit : 'Classic'
  const accent = cleanStudioAccent(profile.accent) || characterPalettes[form.id].color
  return { form, identity: { form: form.id, accent, gear, outfit } }
}

export function useStudioProfile() {
  const snapshot = useSyncExternalStore(subscribeStudioProfile, studioProfileSnapshot)
  const [program, setProgram] = useState([])
  useEffect(() => {
    let mounted = true
    readStudioProgram().then(data => { if (mounted) setProgram(data) }).catch(() => {})
    return () => { mounted = false }
  }, [])
  return useMemo(() => {
    const [profiles, profile, avatar] = JSON.parse(snapshot)
    const completions = Number.isSafeInteger(avatar.completions) && avatar.completions >= 0 ? avatar.completions : 0
    return { profiles, profile, avatar, rewards: rewardState(avatar), completions, program, ...studioAppearance(profile, avatar, program) }
  }, [snapshot, program])
}
