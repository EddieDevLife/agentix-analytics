import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const version = 'agentix.contracts.v1'
const files = ['lib/agentix/contracts.ts', 'lib/agentix/types.ts']
const canonicalContracts = findCanonical('generated/typescript/agentix-contracts.ts')

function normalize(content) {
  return content.replace(/\r\n/g, '\n')
}

function findCanonical(relativePath) {
  const candidates = [
    resolve(process.cwd(), '../agentix-release', relativePath),
    resolve(process.cwd(), 'agentix-release', relativePath),
  ]
  return candidates.find((candidate) => existsSync(candidate))
}

for (const file of files) {
  const content = readFileSync(file, 'utf8')
  if (!content.includes(version)) {
    throw new Error(`${file} is not aligned with ${version}`)
  }
}

if (canonicalContracts) {
  const local = normalize(readFileSync('lib/agentix/contracts.ts', 'utf8'))
  const canonical = normalize(readFileSync(canonicalContracts, 'utf8'))
  if (local !== canonical) {
    throw new Error(
      `lib/agentix/contracts.ts drifted from ${canonicalContracts}. Regenerate or copy the canonical contract artifact.`,
    )
  }
} else {
  console.warn('canonical agentix-release TypeScript contract not found; skipped drift comparison')
}

console.log(`contracts ok: ${version}`)
