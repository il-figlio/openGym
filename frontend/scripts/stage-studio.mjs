import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const source = new URL('../studio-source/', import.meta.url)
const output = new URL('../public/studio/', import.meta.url)
await mkdir(output, { recursive: true })
const program = JSON.parse(await readFile(new URL('program.json', source), 'utf8'))
await Promise.all([
  copyFile(new URL('avatars.webp', source), new URL('avatars.webp', output)),
  writeFile(new URL('program.json', output), JSON.stringify(program)),
])
