import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { evidenceFile, gateRoute, launchBrowser, loginTutor, openPage, saveScreenshot, startRun } from './harness.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const plan = process.env.E2E_EVIDENCE_PLAN || '056-telas-tutor-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-20-detalhe-agendamento.mjs',
  evidence: evidenceFile(plan, 'mix-20-detalhe-agendamento.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
const activeText = (page, text) => page.getByText(text, { exact: true }).and(page.locator(':not([aria-hidden="true"] *)'))

// v1.1 (plano 056, quadro T-BookingDetail).
const SUCCESS = 'rgb(42, 88, 23)' // feedback.success
const SUPPORT = 'rgb(0, 122, 119)' // support.default (valor)
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary (ícones)
const LINK = 'rgb(176, 18, 86)' // action.link
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const WHITE = 'rgb(255, 255, 255)' // surface.default
const LOCATION = 'Endereço de teste mix-20 detalhe do agendamento'
const PROVIDER = 'Groomer de Teste'
const PET_LINE = 'Josefino · Cão · Pequeno · 4 anos'

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}

async function styleOf(locator) {
  return locator.evaluate(el => {
    const painted = node => { const c = getComputedStyle(node); return c.borderTopWidth !== '0px' || c.backgroundColor !== 'rgba(0, 0, 0, 0)' }
    const box = painted(el) ? el : ([...el.querySelectorAll('*')].find(painted) ?? el)
    const cs = getComputedStyle(box)
    return { color: getComputedStyle(el).color, background: cs.backgroundColor, height: box.getBoundingClientRect().height, radius: cs.borderRadius, borderWidth: cs.borderTopWidth, border: cs.borderTopColor }
  })
}

// Sobe do texto até o bloco de cartão (borda 1 pt e raio 12 pt), que é o MGCard.
async function cardStyleFrom(locator) {
  return locator.evaluate(node => {
    let el = node
    while (el && !(getComputedStyle(el).borderTopWidth === '1px' && getComputedStyle(el).borderRadius === '12px')) el = el.parentElement
    return el ? { borderWidth: getComputedStyle(el).borderTopWidth, radius: getComputedStyle(el).borderRadius } : null
  })
}

async function strokesIn(scope) {
  return scope.locator('svg').evaluateAll(nodes => nodes.map(node => (node.getAttribute('stroke') || getComputedStyle(node).stroke || '').replace(/\s+/g, '').toLowerCase()))
}

let browser
let guarded = false
const bookingId = randomUUID()
try {
  const database = new URL(process.env.DATABASE_URL)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) || !/^\/mygroomer_e2e(?:_[1-9]\d?)?$/.test(database.pathname)) throw new Error('Recusando banco fora do e2e')
  guarded = true
  // Agendamento confirmado do tutor de teste, com pet e preço reais. Removido no finally.
  await pool.query(`INSERT INTO bookings(id, customer_id, provider_service_id, scheduled_at, booking_status, customer_location, pet_id, service_price, duration_minutes)
    VALUES($1, '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000010', NOW()+INTERVAL '2 days', 'confirmed', $2, '10000000-0000-4000-8000-000000000060', 80, 40)`, [bookingId, LOCATION])

  browser = await launchBrowser()
  const page = await openPage(browser)
  const gate = { fail: true, delayMs: 0 }
  await gateRoute(page, /\/api\/v1\/bookings\/[^/?]+(?:\?.*)?$/, gate)
  await loginTutor(page)
  await page.getByText('Agendamentos', { exact: true }).click()
  await page.getByRole('button').filter({ has: page.getByText(LOCATION, { exact: true }) }).first().click()

  // --- Erro (tela 20) ---
  await activeText(page, 'Não foi possível carregar este agendamento.').waitFor({ timeout: 20000 })
  check('AC-08 erro do detalhe aparece com texto e ação de nova tentativa', await page.getByRole('button', { name: 'Tentar novamente', exact: true }).isVisible())
  await shot(page, 'detalhe-erro')

  // --- Carregando (tela 20) ---
  gate.fail = false
  gate.delayMs = 2500
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await page.getByLabel('Carregando agendamento', { exact: true }).waitFor({ timeout: 5000 })
  check('AC-08 carregamento do detalhe mostra indicador rotulado', await page.getByLabel('Carregando agendamento', { exact: true }).isVisible())
  await shot(page, 'detalhe-carregando')

  // --- Detalhe carregado ---
  gate.delayMs = 0
  await activeText(page, 'Detalhe do agendamento').waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Mensagem', exact: true }).waitFor({ timeout: 15000 })

  const status = await styleOf(activeText(page, 'Confirmado').first())
  check('AC-09 status Confirmado com texto em semântica de sucesso (R6)', status.color === SUCCESS, status.color)

  const header = await cardStyleFrom(activeText(page, `com ${PROVIDER}`).first())
  check('v1.1 cabeçalho do agendamento em cartão de raio 12 com borda 1 pt', header?.borderWidth === '1px' && header?.radius === '12px', JSON.stringify(header))
  check('v1.1 avatar do profissional presente no cabeçalho', await page.locator('[aria-label="' + PROVIDER + '"]').and(page.locator(':not([aria-hidden="true"] *)')).count() >= 1)

  const details = await cardStyleFrom(activeText(page, 'Referência'))
  check('v1.1 detalhes em cartão de raio 12 com borda 1 pt', details?.borderWidth === '1px' && details?.radius === '12px', JSON.stringify(details))

  check('v1.1 valor estimado no cartão do cabeçalho', await activeText(page, 'Valor estimado').isVisible())
  const valorTexto = page.getByText(/80,00/).and(page.locator(':not([aria-hidden="true"] *)'))
  check('AC-13 valor do atendimento segue R$ 80,00', await valorTexto.count() === 1)
  const valorStyle = await valorTexto.evaluate(el => ({ color: getComputedStyle(el).color, family: getComputedStyle(el).fontFamily }))
  check('v1.1 valor em numeric (Nunito 800) e support.default', valorStyle.color === SUPPORT && /Nunito-ExtraBold/.test(valorStyle.family), JSON.stringify(valorStyle))
  const valorSurface = await valorTexto.evaluate(el => {
    let node = el
    while (node && getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.parentElement
    return node ? getComputedStyle(node).backgroundColor : ''
  })
  check('AC-04 valor sobre surface.default com 4,5:1 ou mais', valorSurface === WHITE && ratio(valorStyle.color, valorSurface) >= 4.5, `${valorSurface} ${ratio(valorStyle.color, valorSurface).toFixed(2)}:1`)

  const strokes = await strokesIn(page.locator('body'))
  check('v1.1 ícones das linhas em text.primary', strokes.includes('#492f35') || strokes.includes('rgb(73,47,53)'), JSON.stringify([...new Set(strokes)]))
  check('AC-13 linha do pet segue exibida com dados reais', await activeText(page, PET_LINE).count() === 1)

  const mensagem = page.getByRole('button', { name: 'Mensagem', exact: true })
  const mensagemStyle = await styleOf(mensagem)
  check('v1.1 Mensagem é ação secundária (branco, borda 1, texto action.link) com altura 44 ou mais', mensagemStyle.background === WHITE && mensagemStyle.borderWidth === '1px' && mensagemStyle.height >= 44 && await mensagem.getByText('Mensagem', { exact: true }).evaluate(el => getComputedStyle(el).color) === LINK, JSON.stringify(mensagemStyle))
  const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true })
  if (await cancelar.count()) {
    check('v1.1 Cancelar em contorno feedback.error', await cancelar.getByText('Cancelar', { exact: true }).evaluate(el => getComputedStyle(el).color) === ERROR)
  }
  await shot(page, 'detalhe-agendamento')

  // Linha de ações fica no fim da tela (abaixo da dobra): rola todos os contêineres roláveis até o fim.
  await mensagem.evaluate(el => {
    let node = el.parentElement
    while (node) {
      const { overflowY } = getComputedStyle(node)
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) node.scrollTop = node.scrollHeight
      node = node.parentElement
    }
  })
  await mensagem.scrollIntoViewIfNeeded()
  await shot(page, 'detalhe-acoes')
} catch (error) {
  run.fail(error)
} finally {
  if (guarded) await pool.query('DELETE FROM bookings WHERE id=$1', [bookingId]).catch(error => run.fail(error))
  await pool.end()
  await run.finish(browser)
}
