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
  command: 'node --import ./e2e/preload.mjs e2e/mix-34-ficha-atendimento.mjs',
  evidence: evidenceFile(plan, 'mix-34-ficha-atendimento.log'),
})
const { check, fail, finish } = run
const base = `${apiUrl}/api/v1`
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))

// Tokens resolvidos (tokens/colors.ts) em rgb para leitura computada.
// v1.1 (plano 057).
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary #C42D6F
const LINK = 'rgb(176, 18, 86)' // action.link #B01256
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary #492F35
const DISABLED = 'rgb(239, 232, 228)' // state.disabledSurface #EFE8E4
const WHITE = 'rgb(255, 255, 255)'

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const addDays = (date, days) => {
  const value = new Date(`${date}T12:00:00-03:00`)
  value.setUTCDate(value.getUTCDate() + days)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value)
}
const bookingDay = addDays(today, 4)
// Dia separado da solicitação pendente: o atendimento concluído não compete com o card de Solicitações.
const doneDay = addDays(today, 6)

let tutorToken, providerToken, offer, pet, location, savedRoutine, pool
let bookingId = null
let completedBookingId = null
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
  const requestBody = scheduledAt => ({
    pet_id: pet.id,
    provider_service_id: offer.id,
    scheduled_at: scheduledAt,
    customer_location: location.address,
    customer_latitude: Number(location.latitude),
    customer_longitude: Number(location.longitude),
  })
  const created = await request('/bookings', 'POST', requestBody(slots[0]))
  bookingId = created.data.booking.id

  // Atendimento concluído deste groomer para o mesmo pet (alimenta o selo "Você" do histórico).
  // Caminho da API: solicitação do tutor -> aceite (confirmed) -> in_progress -> completed pelo groomer.
  // Em LOCAL_TEST_MODE não há pagamento nem worker de repasse, então a transição não depende de Asaas.
  const doneSlots = (await request(`/bookings/slots?provider_service_id=${offer.id}&pet_id=${pet.id}&date=${doneDay}`)).data.slots
  if (!doneSlots.length) throw new Error('Sem horário livre para o atendimento concluído de teste')
  const done = await request('/bookings', 'POST', requestBody(doneSlots[0]))
  completedBookingId = done.data.booking.id
  for (const status of ['confirmed', 'in_progress', 'completed']) {
    await request(`/bookings/${completedBookingId}/status`, 'PATCH', { booking_status: status }, providerToken)
  }
}

async function cleanup() {
  if (savedRoutine) await request('/providers/weekly-availability', 'PUT', savedRoutine, providerToken).catch(() => {})
  if (pool) {
    // Atendimento concluído não aceita cancelamento pela API (COMPLETED não tem transições): remove o registro de teste.
    if (completedBookingId) await pool.query('DELETE FROM bookings WHERE id = $1', [completedBookingId]).catch(error => fail(error))
    if (bookingId) await pool.query('DELETE FROM bookings WHERE id = $1', [bookingId]).catch(error => fail(error))
    await pool.end().catch(() => {})
  }
}

const openRequests = async page => {
  const nav = page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true }))
  await nav.first().click()
  await page.getByText('Solicitações recebidas', { exact: true }).waitFor({ timeout: 15000 })
}

async function openFichaFromRequests(page) {
  await openRequests(page)
  await createdCard(page).click()
  await page.getByRole('heading', { name: 'Ficha do atendimento' }).waitFor({ timeout: 15000 })
  // O cabeçalho aparece durante o carregamento: espera as seções (só existem com os dados).
  await page.getByRole('group', { name: 'Pet', exact: true }).last().waitFor({ timeout: 15000 })
}

// Telas empilhadas permanecem no DOM: a ficha é empilhada por último, então vale o último visível.
async function lastVisible(locator) {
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

// Primeiro fundo não transparente acima do texto (sobe até o card que o contém).
async function backgroundAbove(locator) {
  return locator.evaluate(el => {
    let node = el
    for (let depth = 0; node && depth < 6; depth += 1, node = node.parentElement) {
      const background = getComputedStyle(node).backgroundColor
      if (background !== 'rgba(0, 0, 0, 0)') return background
    }
    return ''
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
  await gateRoute(loadingPage, `**/api/v1/providers/requests/${bookingId}/profile`, { delayMs: 2500 })
  await openRequests(loadingPage)
  await createdCard(loadingPage).click()
  check('AC-08 carregando mostra o indicador da ficha', await loadingPage.getByRole('progressbar', { name: 'Carregando ficha' }).isVisible().catch(() => false))
  await shot(loadingPage, 'mix-34-ficha-carregando')
  await loadingPage.close()

  // FE-02 erro com texto e recuperação
  const errorPage = await openPage(browser)
  await loginProfessional(errorPage)
  const errorGate = { fail: true, delayMs: 0 }
  await gateRoute(errorPage, `**/api/v1/providers/requests/${bookingId}/profile`, errorGate)
  await openRequests(errorPage)
  await createdCard(errorPage).click()
  check('AC-08 erro mostra a mensagem com texto', await errorPage.getByText('Não foi possível carregar a ficha.').waitFor({ timeout: 20000 }).then(() => true, () => false))
  await shot(errorPage, 'mix-34-ficha-erro')
  errorGate.fail = false
  await errorPage.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  check('AC-08 tentar novamente recupera a ficha', await errorPage.getByRole('group', { name: 'Pet', exact: true }).last().waitFor({ timeout: 15000 }).then(() => true, () => false))
  await errorPage.close()

  const page = await openPage(browser)
  await loginProfessional(page)
  await openFichaFromRequests(page)

  // Pré-condição do R6: o atendimento concluído deste groomer existe na API e entra no histórico da ficha.
  const doneStatus = (await request(`/bookings/${completedBookingId}`, 'GET', undefined, providerToken)).data.booking_status
  const apiProfile = (await request(`/providers/requests/${bookingId}/profile`, 'GET', undefined, providerToken)).data
  check('R6 atendimento concluído deste groomer entra no histórico da ficha (API)', doneStatus === 'completed'
    && apiProfile.history.some(item => item.booking_id === completedBookingId && item.own === true), `status ${doneStatus}`)

  // Topo da ficha (cabeçalho do pet), antes de qualquer rolagem.
  await page.getByRole('heading', { name: 'Ficha do atendimento' }).scrollIntoViewIfNeeded()
  await shot(page, 'ficha-topo')

  // AC-06: ficha mantém tutor, telefone, endereço, atendimentos anteriores, pet, notas e histórico.
  const group = name => page.getByRole('group', { name, exact: true }).last()
  check('AC-06 seções Pet, Saúde e cuidados, Tutor, Suas notas e Histórico', await group('Pet').isVisible()
    && await group('Saúde e cuidados').isVisible()
    && await group('Tutor').isVisible()
    && await group('Suas notas').isVisible()
    && await group('Histórico').isVisible())
  const tutorGroup = group('Tutor')
  check('AC-06 tutor com telefone, endereço e atendimentos anteriores', await tutorGroup.getByText('Telefone', { exact: true }).isVisible()
    && await tutorGroup.getByText('Endereço', { exact: true }).isVisible()
    && await tutorGroup.getByText(/atendimentos? anteriore?s? com você|Primeiro atendimento com você/).isVisible())
  check('AC-06 pet com espécie, porte, raça, idade e peso', (await Promise.all(['Espécie', 'Porte', 'Raça', 'Idade', 'Peso'].map(label => group('Pet').getByText(label, { exact: true }).isVisible()))).every(Boolean))
  check('AC-ui antiga seção "Anamnese" de seis campos saiu (054)', await page.getByRole('group', { name: 'Anamnese' }).count() === 0)

  // Plano 054 AC-09: Josefino (pet migrado) — vacinação não informada, itens com detalhe e "Não informado:".
  const care = group('Saúde e cuidados')
  const careText = await care.innerText()
  check('054 AC-09 ficha do Josefino: vacinação "Não informado"', pet.name === 'Josefino' && /Vacinação em dia\s+Não informado/.test(careText), `${pet.name}: ${careText.slice(0, 80)}`)
  check('054 AC-09 alergia com detalhe "Frango"', /Alergia\s+Frango/.test(careText))
  check('054 AC-09 remédio com detalhe', /Toma remédio\s+Apoquel, 1 comprimido pela manhã/.test(careText))
  check('054 AC-09 "Outros" com o texto migrado', /Outros\s+Comportamento: Fica arisco no começo/.test(careText) && careText.includes('Condições de saúde: Otite recorrente'))
  check('054 AC-09 linha "Não informado:" com os tipos não marcados', careText.includes('Não informado: estresse com secador, agitação com estranhos, cuidado especial.'))
  await care.scrollIntoViewIfNeeded()
  await shot(page, 'ficha-saude-cuidados')

  // AC-10 (054) e D-05 (057): notas de anamnese e histórico continuam.
  const historyGroup = group('Histórico')
  await historyGroup.scrollIntoViewIfNeeded()
  await shot(page, 'ficha-historico')
  const ownBadge = await lastVisible(historyGroup.getByText('Você', { exact: true }))
  check('054 AC-10 histórico mostra o atendimento concluído com o badge Você', Boolean(ownBadge))
  const note = page.getByRole('textbox', { name: 'Nota' }).last()
  const save = page.getByRole('button', { name: 'Salvar nota', exact: true }).last()
  check('AC-08 nota intocada não mostra erro e Salvar nota fica desabilitado', await page.getByText('Informe a nota.', { exact: true }).count() === 0 && await save.isDisabled())
  await note.fill('x')
  await note.fill('')
  check('AC-08 nota vazia mostra o erro com texto e desabilita Salvar nota', await page.getByText('Informe a nota.', { exact: true }).last().isVisible() && await save.isDisabled())
  check('AC-08 Salvar nota desabilitado usa superfície desabilitada', (await backgroundAbove(save.getByText('Salvar nota', { exact: true }))) === DISABLED)
  const noteText = `Nota 057 ${Date.now()}`
  await note.fill(noteText)
  const saveBg = await backgroundAbove(save.getByText('Salvar nota', { exact: true }))
  check('AC-ui Salvar nota habilitado é action.primary com texto branco', saveBg === CTA_PINK && (await styleOf(save.getByText('Salvar nota', { exact: true }))).color === WHITE, saveBg)
  await save.click()
  await page.getByText('Nota salva.', { exact: true }).last().waitFor({ timeout: 15000 })
  const saved = (await request(`/providers/requests/${bookingId}/profile`, 'GET', undefined, providerToken)).data.notes
  check('054 AC-10 nota de anamnese salva e listada', saved.some(item => item.note === noteText) && await group('Suas notas').getByText(noteText, { exact: true }).count() > 0)

  // Ações: Ver agendamento e Mensagens em action.link; status com texto no topo.
  check('AC-ui status com texto no topo da ficha', Boolean(await lastVisible(page.getByText('Pendente', { exact: true }))))
  check('AC-ui Ver agendamento em action.link', (await styleOf(page.getByRole('button', { name: 'Ver agendamento', exact: true }).last().getByText('Ver agendamento', { exact: true }))).color === LINK)
  check('AC-06 Mensagens com o tutor disponível na ficha', await page.getByRole('button', { name: /^Mensagens com / }).last().isVisible())
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('AC-09 sem rolagem horizontal em 390 pt', overflow <= 1, `overflow ${overflow}`)
  await shot(page, 'mix-34-ficha-atendimento')

  // Plano 054 AC-09: variação "Nada a informar" com vacinação em dia (resposta da API ajustada só neste caso).
  const variant = await openPage(browser)
  await variant.route(`**/api/v1/providers/requests/${bookingId}/profile`, async route => {
    const response = await route.fetch()
    const body = await response.json()
    body.data.anamnesis = { vaccination_status: 'up_to_date', nothing_to_report: true, items: [] }
    await route.fulfill({ response, json: body })
  })
  await loginProfessional(variant)
  await openFichaFromRequests(variant)
  const variantText = await variant.getByRole('group', { name: 'Saúde e cuidados', exact: true }).last().innerText()
  check('054 AC-09 vacinação em dia mostra "Sim"', /Vacinação em dia\s+Sim/.test(variantText), variantText)
  check('054 AC-09 "Nada a informar" aparece sozinho, sem "Não informado:"', variantText.includes('Nada a informar') && !variantText.includes('Não informado:'))
  await variant.getByRole('group', { name: 'Saúde e cuidados', exact: true }).last().scrollIntoViewIfNeeded()
  await shot(variant, 'ficha-nada-a-informar')
  await variant.close()
  await page.close()
}

await execute()
