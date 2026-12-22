import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const TARGET = process.env.TARGET || 'HEAD'
const PREVIOUS = process.env.PREVIOUS || ''
const TAG = process.env.TAG || ''
const REPO = process.env.REPO || ''
const outputPath = process.argv[2] || 'release-body.md'

const SECTIONS = [
  { key: 'feat', title: 'Features' },
  { key: 'fix', title: 'Fixes' },
  { key: 'other', title: 'Other Changes' },
]

function getSubjects() {
  const range = PREVIOUS ? `${PREVIOUS}..${TARGET}` : TARGET
  const output = execFileSync('git', ['log', '--no-merges', '--format=%s', range], {
    encoding: 'utf8',
  })
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function classify(subject) {
  const match = /^([a-zA-Z]+)(?:\(([^)]+)\))?!?:\s+(.+)$/.exec(subject)
  if (!match) return { section: 'other', scope: '', message: subject }

  const type = match[1].toLowerCase()
  const scope = match[2] || ''
  const message = match[3].trim()

  if (type === 'chore' && scope === 'release') return null
  if (type === 'feat') return { section: 'feat', scope, message }
  if (type === 'fix') return { section: 'fix', scope, message }
  return { section: 'other', scope, message }
}

function formatCommit({ scope, message }) {
  const text = message.charAt(0).toUpperCase() + message.slice(1)
  return scope ? `- **${scope}:** ${text}` : `- ${text}`
}

const entries = SECTIONS.map((section) => ({ ...section, items: [] }))
const byKey = new Map(entries.map((entry) => [entry.key, entry]))

for (const subject of getSubjects()) {
  const item = classify(subject)
  if (!item) continue
  byKey.get(item.section).items.push(formatCommit(item))
}

const fixed = `Desktop and Android builds.

- Windows: NSIS installer (\`.exe\`)
- macOS: universal \`.dmg\` (Apple Silicon + Intel)
- Android: universal release APK (\`.apk\`) — signed, all ABIs

Desktop builds are unsigned. Windows shows a SmartScreen prompt; on macOS,
right-click the app → Open the first time.`

const sections = ['## What\'s Changed']
for (const section of entries) {
  if (section.items.length === 0) continue
  sections.push(`### ${section.title}\n${section.items.join('\n')}`)
}
if (entries.every((section) => section.items.length === 0)) {
  sections.push('No changes recorded.')
}

const compareUrl = PREVIOUS
  ? `https://github.com/${REPO}/compare/${PREVIOUS}...${TAG}`
  : `https://github.com/${REPO}/commits/${TAG}`

const body = `${fixed}\n\n${sections.join('\n\n')}\n\n**Full Changelog**: ${compareUrl}\n`
writeFileSync(outputPath, body, 'utf8')
