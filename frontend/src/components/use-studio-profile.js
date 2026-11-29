import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { cleanStudioAccent, readStudioProgram, subscribeStudioProfile, studioProfileSnapshot } from '../lib/studio.js'
import { forms, sockets } from '../lib/studio-engine/avatar3d.js'
import { gearAvailable, rewardState } from '../lib/studio-rewards.js'

export const outfits = ['Classic', 'Alpine', 'Clay', 'Midnight', 'Summit']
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

export function prepareStudioLook(preset, { avatar, identity, program }) {
  const color = cleanStudioAccent(preset?.accent)
  if (preset?.format !== 'bodybeast.look' || preset.version !== 1 || !color ||
    !forms.some(form => form.id === preset.form) || !outfits.includes(preset.outfit) ||
    !preset.gear || typeof preset.gear !== 'object' || Array.isArray(preset.gear) ||
    typeof preset.matchAppAccent !== 'boolean') throw new Error('Choose a BodyBeast look file.')
  const catalog = Object.entries(sockets)
  for (const [slot, name] of Object.entries(preset.gear)) {
    const choices = catalog.find(([key]) => key === slot)?.[1]
    if (!choices || (name !== 'None' && !choices.some(([item]) => item === name))) throw new Error('That look uses gear outside the BodyBeast catalog.')
  }
  const locked = []
  const gear = Object.fromEntries(catalog.map(([slot]) => {
    const name = preset.gear[slot] ?? 'None'
    if (gearAvailable(slot, name, avatar)) return [slot, name]
    locked.push(name)
    return [slot, identity.gear[slot]]
  }))
  const outfit = outfitAvailable(preset.outfit, avatar, program) ? preset.outfit : identity.outfit
  if (outfit !== preset.outfit) locked.push(preset.outfit)
  return { appearance: { form: preset.form, accent: color, outfit, gear, matchAppAccent: preset.matchAppAccent }, locked }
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
    const form = forms.find(form => form.id === profile.form) || forms[0]
    const completions = Number.isSafeInteger(avatar.completions) && avatar.completions >= 0 ? avatar.completions : 0
    const gear = Object.fromEntries(Object.keys(sockets).map(slot => {
      const legacy = (slot === 'wrists' && avatar.accessory === 'Gold wrist wraps') || (slot === 'shoulders' && avatar.accessory === 'Prism pauldrons')
      const name = avatar.gear?.[slot] ?? (legacy ? avatar.accessory : 'None')
      return [slot, gearAvailable(slot, name, avatar) ? name : 'None']
    }))
    const outfit = outfitAvailable(avatar.outfit, avatar, program) ? avatar.outfit : 'Classic'
    const accent = cleanStudioAccent(profile.accent) || characterPalettes[form.id].color
    return { profiles, profile, avatar, rewards: rewardState(avatar), form, completions, program, identity: { form: form.id, accent, gear, outfit } }
  }, [snapshot, program])
}
