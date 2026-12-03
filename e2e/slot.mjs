// Pilhas e2e isoladas por agente. Uso, em React App/:
//   node e2e/slot.mjs start <n>   sobe API (3100+n, banco mygroomer_e2e_<n>, Redis índice n) e Expo web (8090+n)
//   node e2e/slot.mjs stop <n>    encerra as duas
//   node e2e/slot.mjs status      lista os slots ativos
// Depois: E2E_SLOT=<n> node --import ./e2e/preload.mjs e2e/<fluxo>.mjs
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const apiRoot = path.resolve(appRoot, '../API')
const stateDir = path.join(here, '.slots')

const [command, raw] = process.argv.slice(2)

function ports(slot) {
  return { api: 3100 + slot, app: 8090 + slot }
}

async function waitFor(url, label, timeoutMs = 240000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  throw new Error(`${label} não respondeu em ${url}`)
}

function launch(slot, name, cmd, args, cwd, env) {
  mkdirSync(stateDir, { recursive: true })
  const log = openSync(path.join(stateDir, `${slot}-${name}.log`), 'a')
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', log, log], shell: process.platform === 'win32' && cmd === 'npx' })
  child.unref()
  return child.pid
}

function killTree(pid) {
  if (!pid) return
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
  else try { process.kill(-pid) } catch {}
}

async function start(slot) {
  const { api, app } = ports(slot)
  process.env.E2E_SLOT = String(slot)
  // Banco e migrações antes da API subir.
  const database = await import('./database.mjs')
  const url = database.applyE2eDatabaseUrl()
  await database.ensureDatabase(url)
  await database.migrateIfNeeded(url)
  const apiPid = launch(slot, 'api', process.execPath, ['start-e2e.mjs'], apiRoot, {
    E2E_SLOT: String(slot), PORT: String(api), CLIENT_URL: `http://localhost:${app}`,
  })
  const appPid = launch(slot, 'app', 'npx', ['expo', 'start', '--web', '--offline', '--max-workers', '2', '--port', String(app)], appRoot, {
    EXPO_PUBLIC_API_URL: `http://localhost:${api}/api/v1`, EXPO_PUBLIC_SOCKET_URL: `http://localhost:${api}`, CI: '1',
  })
  writeFileSync(path.join(stateDir, `${slot}.json`), JSON.stringify({ slot, apiPid, appPid, api, app }))
  await waitFor(`http://127.0.0.1:${api}/api/v1/runtime`, 'API')
  await waitFor(`http://localhost:${app}`, 'Expo')
  console.log(`slot ${slot} pronto: API :${api} (mygroomer_e2e_${slot}), app :${app}. Use E2E_SLOT=${slot}.`)
}

function stop(slot) {
  const file = path.join(stateDir, `${slot}.json`)
  if (!existsSync(file)) return console.log(`slot ${slot} não está ativo`)
  const state = JSON.parse(readFileSync(file, 'utf8'))
  killTree(state.apiPid)
  killTree(state.appPid)
  rmSync(file)
  console.log(`slot ${slot} encerrado`)
}

function status() {
  if (!existsSync(stateDir)) return console.log('nenhum slot ativo')
  for (const name of readdirSync(stateDir).filter(file => file.endsWith('.json'))) console.log(readFileSync(path.join(stateDir, name), 'utf8'))
}

const slot = Number(raw)
if (command === 'status') status()
else if (!/^[1-9]\d?$/.test(raw ?? '')) { console.error('uso: node e2e/slot.mjs start|stop <1-99> | status'); process.exit(2) }
else if (command === 'start') await start(slot)
else if (command === 'stop') stop(slot)
else { console.error('comando desconhecido'); process.exit(2) }
