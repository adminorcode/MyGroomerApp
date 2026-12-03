import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const skip = new Set(['harness.mjs', 'preload.mjs', 'database.mjs', 'run-suite.mjs', 'visual-helpers.mjs', 'visual-audit.mjs', 'slot.mjs', 'tokens.mjs'])
const specs = readdirSync(here)
  .filter(name => name.endsWith('.mjs') && !skip.has(name) && !name.startsWith('_'))
  .sort()
  // E2E_SHARD=i/n roda só a fatia i de n (1-based), para dividir a suíte entre slots:
  // E2E_SLOT=1 E2E_SHARD=1/3 node e2e/run-suite.mjs, E2E_SLOT=2 E2E_SHARD=2/3 …
  .filter((_, index) => {
    const shard = process.env.E2E_SHARD
    if (!shard) return true
    const [part, total] = shard.split('/').map(Number)
    if (!(part >= 1 && total >= part)) throw new Error('E2E_SHARD inválido; use i/n')
    return index % total === part - 1
  })

let failed = 0
for (const spec of specs) {
  console.log(`\n=== ${spec} ===`)
  const result = spawnSync(process.execPath, ['--import', './e2e/preload.mjs', `e2e/${spec}`], {
    cwd: appRoot,
    stdio: 'inherit',
    env: process.env,
  })
  if (result.status !== 0) {
    failed += 1
    console.error(`fail ${spec} exit ${result.status ?? 'desconhecido'}`)
  } else {
    console.log(`ok ${spec}`)
  }
}

console.log(`\nSUITE DONE failed=${failed} total=${specs.length}`)
process.exitCode = failed ? 1 : 0
