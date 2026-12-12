import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  evidenceFile,
  fixtures,
  gateRoute,
  launchBrowser,
  loginProfessional,
  openPage,
  saveScreenshot,
  startRun, apiUrl } from './harness.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))

const plan = '027-mistura-acolhedora-editorial'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-33-detalhe-resposta.mjs',
  evidence: evidenceFile(plan, 'mix-33-detalhe-resposta.log'),
})
const { check, fail, finish } = run
const base = `${apiUrl}/api/v1`
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))

// Tokens resolvidos (tokens/colors.ts) em rgb para leitura computada.
// v1.1 (plano 057).
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary #C42D6F
const LINK = 'rgb(176, 18, 86)' // action.link #B01256
const SUPPORT = 'rgb(0, 122, 119)' // support.default #007A77
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary #492F35
const WHITE = 'rgb(255, 255, 255)'

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const addDays = (date, days) => {
  const value = new Date(`${date}T12:00:00-03:00`)
  value.setUTCDate(value.getUTCDate() + days)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value)
}
const bookingDay = addDays(today, 4)

let tutorToken, providerToken, offer, pet, location, savedRoutine, pool, tutorName
let bookingId = null
let browser

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function createdCard(page) {
  const when = new Date(`${bookingDay}T12:00:00-03:00`)
  const day = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric' }).format(when)
  const month = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long' }).format(when)
  return page.getByRole('button', { name: new RegExp(`^Abrir ficha de ${escapeRegExp(pet.name)},`) })
    .filter({ hasText: `${day} de ${month}` })
}

async function request(route, method = 'GET', body, token = tutorToken) {
  const response = await fetch(base + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  const raw = await response.text()
  const result = raw ? JSON.parse(raw) : {}
  if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${JSON.stringify(result)}`)
  return result
}

async function setup() {
  const db = new URL(process.env.DATABASE_URL)
  if (process.env.LOCAL_TEST_MODE !== 'true' || !['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) || !/^\/mygroomer_e2e(?:_[1-9]\d?)?$/.test(db.pathname)) {
    throw new Error('Recusando banco fora do ambiente local')
  }
  pool = new Pool({ connectionString: process.env.DATABASE_URL })
  tutorToken = (await request('/auth/login', 'POST', fixtures.tutor, null)).token
  providerToken = (await request('/auth/login', 'POST', fixtures.groomer, null)).token
  savedRoutine = (await request('/providers/weekly-availability', 'GET', undefined, providerToken)).data
  const days = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(key => [key, {
    enabled: true, start: '08:00', end: '21:00', break_start: null, break_end: null,
  }]))
  await request('/providers/weekly-availability', 'PUT', { days, travel_gap_minutes: 15, manual_fit: false }, providerToken)
  pet = (await request('/pets')).data[0]
  offer = (await request('/providers?limit=20', 'GET', undefined, providerToken)).data.find(item => item.is_active && item.service_name === 'Banho')
  location = (await request('/providers/service-location', 'GET', undefined, providerToken)).data
  if (!pet || !offer) throw new Error('A conta de demonstração não tem pet ou oferta de banho')
  const slots = (await request(`/bookings/slots?provider_service_id=${offer.id}&pet_id=${pet.id}&date=${bookingDay}`)).data.slots
  if (!slots.length) throw new Error('Sem horário livre para a solicitação de teste')
  const created = await request('/bookings', 'POST', {
    pet_id: pet.id,
    provider_service_id: offer.id,
    scheduled_at: slots[0],
    customer_location: location.address,
    customer_latitude: Number(location.latitude),
    customer_longitude: Number(location.longitude),
  })
  bookingId = created.data.booking.id
  const detail = await request(`/bookings/${bookingId}`, 'GET', undefined, providerToken)
  tutorName = detail.data.customer_name?.trim() || 'Tutor não informado'
}

async function cleanup() {
  if (savedRoutine) await request('/providers/weekly-availability', 'PUT', savedRoutine, providerToken).catch(() => {})
  if (pool) {
    if (bookingId) await pool.query('DELETE FROM bookings WHERE id = $1', [bookingId]).catch(error => fail(error))
    await pool.end().catch(() => {})
  }
}

const openRequests = async page => {
  const nav = page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true }))
  await nav.first().click()
  await page.getByText('Solicitações recebidas', { exact: true }).waitFor({ timeout: 15000 })
}

async function openDetailFromRequests(page) {
  await openRequests(page)
  await createdCard(page).click()
  await page.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
  await page.getByText('Detalhes do agendamento', { exact: true }).waitFor({ timeout: 15000 })
  // O cabeçalho aparece durante o carregamento: espera o bilhete (só existe com os dados).
  // Plano 059: pedido com taxa gravada mostra "Total estimado"; pedido antigo, "Valor estimado".
  await page.getByText(/^(Total|Valor) estimado$/).filter({ visible: true }).last().waitFor({ timeout: 15000 })
}

// Telas empilhadas permanecem no DOM: a tela de detalhe é empilhada por último, então vale o último visível.
async function firstVisible(locator) {
  const count = await locator.count()
  for (let index = count - 1; index >= 0; index -= 1) {
    const item = locator.nth(index)
    if (await item.isVisible()) return item
  }
  return null
}

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

async function styleOf(locator) {
  return locator.evaluate(el => {
    const cs = getComputedStyle(el)
    return { color: cs.color, background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, radius: cs.borderRadius, minHeight: cs.minHeight }
  })
}

// Cor do traço do ícone SVG que acompanha o texto (sobe até o bloco que contém o ícone).
async function iconStrokeNear(locator) {
  return locator.evaluate(el => {
    let node = el
    for (let depth = 0; node && depth < 5; depth += 1, node = node.parentElement) {
      const svg = node.querySelector('svg')
      if (svg) {
        const target = svg.querySelector('path, line, polyline, circle, rect') || svg
        return getComputedStyle(target).stroke
      }
    }
    return ''
  })
}

// Primeiro bloco acima do texto que tem borda de 1 pt (card) e raio informado.
async function cardOf(locator) {
  return locator.evaluate(el => {
    let node = el
    for (let depth = 0; node && depth < 8; depth += 1, node = node.parentElement) {
      const cs = getComputedStyle(node)
      if (cs.borderTopWidth === '1px') return { radius: cs.borderRadius, border: cs.borderTopWidth }
    }
    return { radius: '', border: '' }
  })
}

async function execute() {
  try {
    await setup()
    browser = await launchBrowser()
    await scenarios()
  } catch (error) {
    fail(error)
  } finally {
    await cleanup()
    await finish(browser)
  }
}

async function scenarios() {

  // FE-01 carregando
  const loadingPage = await openPage(browser)
  await loginProfessional(loadingPage)
  await gateRoute(loadingPage, `**/api/v1/bookings/${bookingId}`, { delayMs: 2500 })
  await openRequests(loadingPage)
  await createdCard(loadingPage).click()
  await loadingPage.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
  check('AC-08 carregando mostra o indicador do detalhe', await loadingPage.getByLabel('Carregando detalhes do agendamento').isVisible().catch(() => false))
  await shot(loadingPage, 'mix-33-detalhe-carregando')
  await loadingPage.close()

  // FE-02 erro com texto e recuperação
  const errorPage = await openPage(browser)
  await loginProfessional(errorPage)
  const errorGate = { fail: true, delayMs: 0 }
  await gateRoute(errorPage, `**/api/v1/bookings/${bookingId}`, errorGate)
  await openRequests(errorPage)
  await createdCard(errorPage).click()
  await errorPage.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
  check('AC-08 erro mostra a mensagem com texto', await errorPage.getByText('Não foi possível carregar este agendamento.').waitFor({ timeout: 20000 }).then(() => true, () => false))
  await shot(errorPage, 'mix-33-detalhe-erro')
  errorGate.fail = false
  await errorPage.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  check('AC-08 tentar novamente recupera o detalhe', await errorPage.getByRole('button', { name: 'Aceitar agendamento', exact: true }).waitFor({ timeout: 15000 }).then(() => true, () => false))
  await errorPage.close()

  const page = await openPage(browser)
  await loginProfessional(page)
  await openDetailFromRequests(page)

  // Estrutura v1.1: seções com título fora do card, como no canvas G-ProviderBookingDetail.
  const visibleText = async text => Boolean(await firstVisible(page.getByText(text, { exact: true })))
  check('AC-ui seção Serviço solicitado', await visibleText('Serviço solicitado'))
  check('AC-ui seção Pet com espécie, porte, raça e idade', await visibleText('Espécie') && await visibleText('Porte') && await visibleText('Raça') && await visibleText('Idade'))
  check('AC-ui seção Tutor com telefone e endereço preservados', await visibleText('Tutor') && await visibleText('Telefone') && await visibleText('Endereço'))
  check('AC-ui valor estimado mostrado', await visibleText('Total estimado') || await visibleText('Valor estimado'))
  const priceText = await page.evaluate(() => {
    // Plano 059: pedido com taxa usa o PriceBreakdown (token `numeric`); pedido antigo, o valor de 24 px.
    const total = [...document.querySelectorAll('[data-testid="provider-booking-price-total"]')].filter(node => node.getClientRects().length > 0).pop()
    const fromTotal = total && [...total.querySelectorAll('div')].filter(node => node.children.length === 0 && /^R\$/.test(node.textContent || '')).pop()
    if (fromTotal) {
      const cs = getComputedStyle(fromTotal)
      return { color: cs.color, size: cs.fontSize, family: cs.fontFamily }
    }
    const el = [...document.querySelectorAll('div')].filter(node => node.children.length === 0
      && /^R\$/.test(node.textContent || '')
      && node.getClientRects().length > 0
      && getComputedStyle(node).fontSize === '24px').pop()
    if (!el) return null
    const cs = getComputedStyle(el)
    return { color: cs.color, size: cs.fontSize, family: cs.fontFamily }
  })
  check('AC-ui valor estimado em Nunito 800 e support.default', Boolean(priceText) && priceText.color === SUPPORT && /Nunito-ExtraBold/.test(priceText.family) && ratio(priceText.color, WHITE) >= 4.5, JSON.stringify(priceText))

  // Plano 054 AC-09 no detalhe: "Saúde e cuidados" do pet migrado (Josefino), vindo da ficha.
  const care = page.getByTestId('pet-care-section').last()
  await care.waitFor({ timeout: 15000 })
  const careText = await care.innerText()
  const petData = (await request(`/pets/${pet.id}`)).data
  check('054 AC-09 detalhe mostra "Saúde e cuidados"', /Saúde e cuidados/.test(careText))
  check('054 AC-09 detalhe mostra vacinação "Não informado" no pet migrado', petData.vaccination_status !== null || /Vacinação em dia\s+Não informado/.test(careText), careText.slice(0, 120))
  const itemsOk = petData.care.items.every(item => careText.includes(item.detail?.split('\n')[0] ?? 'Sim, sem detalhes'))
  check('054 AC-09 detalhe mostra cada cuidado com o detalhe', itemsOk, JSON.stringify(petData.care.items.map(item => item.kind)))
  check('054 AC-09 detalhe lista os tipos não marcados em "Não informado:"', petData.care.nothing_to_report || /Não informado: /.test(careText))

  // Ações do pendente: Aceitar (primário), Recusar (secundário) e Propor outro horário (terciário) no rodapé.
  const accept = page.getByRole('button', { name: 'Aceitar agendamento', exact: true })
  const acceptBg = await accept.getByText('Aceitar', { exact: true }).evaluate(el => {
    let node = el
    while (node) { const bg = getComputedStyle(node).backgroundColor; if (bg !== 'rgba(0, 0, 0, 0)') return bg; node = node.parentElement }
    return ''
  })
  check('AC-08 Aceitar é CTA action.primary com texto branco', acceptBg === CTA_PINK && (await styleOf(accept.getByText('Aceitar', { exact: true }))).color === WHITE, acceptBg)
  check('AC-08 Recusar é secundário em action.link', (await styleOf(page.getByRole('button', { name: 'Recusar agendamento', exact: true }).getByText('Recusar', { exact: true }))).color === LINK)
  check('AC-08 Propor outro horário em action.link', (await styleOf(page.getByRole('button', { name: 'Propor outro horário', exact: true }).getByText('Propor outro horário', { exact: true }))).color === LINK)
  check('AC-08 Falar com tutor preservado', await page.getByRole('button', { name: 'Falar com tutor', exact: true }).count() > 0)
  check('AC-08 status pendente oferece aceitar, propor e recusar, sem iniciar atendimento', await page.getByRole('button', { name: 'Propor outro horário', exact: true }).isVisible()
    && await page.getByRole('button', { name: 'Recusar agendamento' }).isVisible()
    && await page.getByRole('button', { name: 'Iniciar atendimento', exact: true }).count() === 0)
  check('AC-ui status com texto e ícone no topo', Boolean(await firstVisible(page.getByText('Pendente', { exact: true }))))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('AC-09 sem rolagem horizontal em 390 pt', overflow <= 1, `overflow ${overflow}`)
  await shot(page, 'mix-33-detalhe-pendente')
  await care.scrollIntoViewIfNeeded()
  await shot(page, 'mix-33-detalhe-cuidados')

  // Aceitar continua mudando o status (regra preservada)
  const statusPatch = page.waitForResponse(
    response => response.url().includes(`/bookings/${bookingId}/status`) && response.request().method() === 'PATCH',
    { timeout: 20000 },
  )
  await accept.scrollIntoViewIfNeeded()
  await accept.click()
  await statusPatch.catch(() => {})
  let confirmed = false
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const detail = await request(`/bookings/${bookingId}`, 'GET', undefined, providerToken)
    if (detail.data.booking_status === 'confirmed') {
      confirmed = true
      break
    }
    await page.waitForTimeout(500)
  }
  check('AC-13 aceitar confirma o agendamento', confirmed)
}

await execute()
