import { evidenceFile, fixtures, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun, apiUrl } from './harness.mjs'

const plan = '027-mistura-acolhedora-editorial'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-32-solicitacoes.mjs',
  evidence: evidenceFile(plan, 'mix-32-solicitacoes.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))
const base = `${apiUrl}/api/v1`

// v1.1 (plano 057): cores dos tokens medidas no navegador.
const SUPPORT = 'rgb(0, 122, 119)' // support.default #007A77: valor estimado
const BAND = 'rgb(251, 241, 236)' // surface.band #FBF1EC: aviso de nova solicitação
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary #C42D6F: Aceitar
const LINK = 'rgb(176, 18, 86)' // action.link #B01256: Recusar
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary #492F35
const WHITE = 'rgb(255, 255, 255)'

let tutorToken, providerToken, pet, offer, location, savedRoutine
const bookingIds = []

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
const today = dayFormat.format(new Date())
const addDays = (date, days) => {
  const value = new Date(`${date}T12:00:00-03:00`)
  value.setUTCDate(value.getUTCDate() + days)
  return dayFormat.format(value)
}
// Mesmo texto que pendingTodayTitle() no app.
const pendingTitle = count => (count === 0 ? 'Nenhuma nova solicitação hoje' : count === 1 ? '1 nova solicitação hoje' : `${count} novas solicitações hoje`)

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
  tutorToken = (await request('/auth/login', 'POST', fixtures.tutor, null)).token
  providerToken = (await request('/auth/login', 'POST', fixtures.groomer, null)).token
  // Gerar horários exige rotina salva (409 sem ela). Salva uma grade ampla e restaura no cleanup.
  savedRoutine = (await request('/providers/weekly-availability', 'GET', undefined, providerToken)).data
  const days = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(key => [key, {
    enabled: true, start: '08:00', end: '21:00', break_start: null, break_end: null,
  }]))
  await request('/providers/weekly-availability', 'PUT', { days, travel_gap_minutes: 15, manual_fit: false }, providerToken)
  pet = (await request('/pets')).data[0]
  offer = (await request('/providers?limit=20', 'GET', undefined, providerToken)).data.find(item => item.is_active && item.service_name === 'Banho')
  location = (await request('/providers/service-location', 'GET', undefined, providerToken)).data
  if (!pet || !offer) throw new Error('A conta de demonstração não tem pet ou oferta de banho')
}

// O tutor pede um horário futuro: o pedido entra em Pendentes e conta no aviso do dia.
async function createRequest() {
  for (let days = 1; days <= 10; days += 1) {
    const date = addDays(today, days)
    const slots = (await request(`/bookings/slots?provider_service_id=${offer.id}&pet_id=${pet.id}&date=${date}`)).data.slots
    if (!slots[0]) continue
    const created = await request('/bookings', 'POST', {
      pet_id: pet.id,
      provider_service_id: offer.id,
      scheduled_at: slots[0],
      customer_location: location.address,
      customer_latitude: Number(location.latitude),
      customer_longitude: Number(location.longitude),
    })
    bookingIds.push(created.data.booking.id)
    return
  }
  throw new Error('Sem horário livre nos próximos 10 dias')
}

async function cleanup() {
  if (savedRoutine) await request('/providers/weekly-availability', 'PUT', savedRoutine, providerToken).catch(() => {})
  for (const id of bookingIds) {
    await request(`/bookings/${id}/status`, 'PATCH', { booking_status: 'cancelled' }, providerToken).catch(() => {})
  }
}

// Cor de fundo efetiva: primeiro ancestral com fundo opaco (cartão, faixa ou canvas).
async function surfaceOf(locator) {
  return locator.evaluate(element => {
    let node = element
    while (node) {
      const value = getComputedStyle(node).backgroundColor
      if (value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') return value
      node = node.parentElement
    }
    return 'rgb(255, 255, 255)'
  })
}

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

async function selectionOf(locator) {
  return locator.evaluate(element => {
    const box = element.firstElementChild ?? element
    const label = box.lastElementChild ?? box
    const cs = getComputedStyle(box)
    return { selected: element.getAttribute('aria-selected'), background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, family: getComputedStyle(label).fontFamily }
  })
}

async function styleOf(locator) {
  return locator.evaluate(element => {
    const cs = getComputedStyle(element)
    return { background: cs.backgroundColor, color: cs.color, border: cs.borderTopColor, selected: element.getAttribute('aria-selected') }
  })
}

let browser
try {
  await setup()
  await createRequest()
  const pendingCount = (await request('/providers/requests?group=pending&limit=100', 'GET', undefined, providerToken)).data.pending_today_count
  browser = await launchBrowser()

  // --- Pendentes (visão padrão da aba) ---
  const page = await openPage(browser)
  await loginProfessional(page)
  await page.getByRole('tab', { name: 'Solicitações', exact: true }).first().click()
  const title = page.getByText('Solicitações recebidas', { exact: true })
  await title.waitFor({ timeout: 15000 })

  const titleStyle = await title.evaluate(element => ({ family: getComputedStyle(element).fontFamily, color: getComputedStyle(element).color }))
  check('AC-ui título Nunito 800 em text.primary sobre o canvas', /Nunito-ExtraBold/.test(titleStyle.family) && titleStyle.color === TEXT_PRIMARY, JSON.stringify(titleStyle))

  // Abas de grupo em chip sm com a seleção D-04; ordem do canvas (Pendentes primeiro, Todas por último).
  const tabNames = await page.getByRole('tab').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label') ?? node.textContent))
  const groupTabs = tabNames.filter(name => ['Pendentes', 'Aceitas', 'Recusadas', 'Todas'].includes(name))
  check('AC-ui abas na ordem Pendentes, Aceitas, Recusadas, Todas', groupTabs.join(',') === 'Pendentes,Aceitas,Recusadas,Todas', groupTabs.join(','))
  const pendentes = await selectionOf(page.getByRole('tab', { name: 'Pendentes', exact: true }))
  check('AC-ui aba ativa segue a D-04 (branco, borda 2 px text.primary, texto 800)', pendentes.selected === 'true' && pendentes.background === WHITE && pendentes.borderWidth === '2px' && pendentes.border === TEXT_PRIMARY && /ExtraBold/.test(pendentes.family), JSON.stringify(pendentes))
  const aceitas = await selectionOf(page.getByRole('tab', { name: 'Aceitas', exact: true }))
  check('AC-ui aba inativa: borda 1 px e texto 600', aceitas.selected === 'false' && aceitas.borderWidth === '1px' && /SemiBold/.test(aceitas.family), JSON.stringify(aceitas))
  const tabTops = await page.getByRole('tab').evaluateAll(nodes => nodes.filter(node => ['Pendentes', 'Aceitas', 'Recusadas', 'Todas'].includes(node.getAttribute('aria-label'))).map(node => Math.round(node.getBoundingClientRect().top)))
  check('AC-09 as quatro abas cabem numa linha em 390 px', new Set(tabTops).size === 1, tabTops.join(','))

  // Aviso de nova solicitação em surface.band com texto primário.
  const banner = page.getByLabel(new RegExp(`^${escape(pendingTitle(pendingCount))}\.`))
  await banner.waitFor({ timeout: 15000 })
  check('AC-08 aviso de nova solicitação em surface.band', (await styleOf(banner)).background === BAND, (await styleOf(banner)).background)
  check('AC-09 texto do aviso usa text.primary', (await styleOf(banner.getByText(new RegExp(escape(pendingTitle(pendingCount)))).first())).color === TEXT_PRIMARY)

  // Card de solicitação: valor estimado em support.default; Aceitar primário; Recusar secundário.
  const article = page.getByRole('article', { name: /^Solicitação de / }).first()
  await article.waitFor({ timeout: 15000 })
  check('AC-ui card mostra "Pet · Serviço"', await article.getByText(/ · Banho$/).first().isVisible())
  // Intl pt-BR põe espaço não separável (U+00A0) entre "R$" e o valor: \s cobre os dois.
  const price = article.getByText(/^R\$\s/).first()
  const priceStyle = await styleOf(price)
  check('AC-ui valor estimado em support.default', priceStyle.color === SUPPORT, priceStyle.color)
  const priceRatio = ratio(priceStyle.color, await surfaceOf(price))
  check('AC-09 valor sobre branco mantém 4,5:1 ou mais', priceRatio >= 4.5, `${priceRatio.toFixed(2)}:1`)
  const aceitarBg = await surfaceOf(article.getByText('Aceitar', { exact: true }))
  check('AC-ui Aceitar usa action.primary', aceitarBg === CTA_PINK, aceitarBg)
  check('AC-ui texto de Aceitar é branco', (await styleOf(article.getByText('Aceitar', { exact: true }))).color === WHITE)
  check('AC-ui Recusar é secundário em action.link', (await styleOf(article.getByText('Recusar', { exact: true }))).color === LINK)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('AC-09 solicitações sem rolagem horizontal em 390 px', overflow <= 0, String(overflow))
  await shot(page, 'solicitacoes-pendentes')

  // --- Carregando (AC-08): indicador com nome acessível ---
  const states = await openPage(browser)
  const gate = { fail: false, delayMs: 8000 }
  await gateRoute(states, '**/api/v1/providers/requests?**', gate)
  await loginProfessional(states)
  await states.getByRole('tab', { name: 'Solicitações', exact: true }).first().click()
  await states.getByRole('progressbar', { name: 'Carregando solicitações' }).waitFor({ timeout: 15000 })
  check('AC-08 carregando mostra indicador com nome acessível', await states.getByRole('progressbar', { name: 'Carregando solicitações' }).isVisible())
  await shot(states, 'solicitacoes-carregando')
  gate.delayMs = 0
  await states.getByRole('progressbar', { name: 'Carregando solicitações' }).waitFor({ state: 'hidden', timeout: 20000 })
  await states.context().close()

  // --- Erro (AC-08): mensagem em texto e nova tentativa ---
  const failing = await openPage(browser)
  const failGate = { fail: true, delayMs: 0 }
  await gateRoute(failing, '**/api/v1/providers/requests?**', failGate)
  await loginProfessional(failing)
  await failing.getByRole('tab', { name: 'Solicitações', exact: true }).first().click()
  await failing.getByText('Não foi possível carregar as solicitações.', { exact: true }).waitFor({ timeout: 15000 })
  check('AC-08 erro mostra a mensagem em texto', await failing.getByText('Não foi possível carregar as solicitações.', { exact: true }).isVisible())
  check('AC-08 erro oferece tentar novamente', await failing.getByRole('button', { name: 'Tentar novamente', exact: true }).isVisible())
  await shot(failing, 'solicitacoes-erro')
  failGate.fail = false
  await failing.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await failing.getByText('Não foi possível carregar as solicitações.', { exact: true }).waitFor({ state: 'hidden', timeout: 20000 })
  check('AC-08 nova tentativa recupera a lista', await failing.getByRole('article').first().waitFor({ timeout: 15000 }).then(() => true, () => false))
  await failing.context().close()

  // --- Vazio (AC-08): aba sem pedidos, com o aviso em zero ---
  const empty = await openPage(browser)
  await empty.route('**/api/v1/providers/requests?**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: { timezone: 'America/Sao_Paulo', group: 'pending', page: 1, limit: 100, pending_today_count: 0, requests: [] } }),
  }))
  await loginProfessional(empty)
  await empty.getByRole('tab', { name: 'Solicitações', exact: true }).first().click()
  await empty.getByText('Nenhuma solicitação', { exact: true }).waitFor({ timeout: 15000 })
  check('AC-08 vazio explica o que aparece em Pendentes', await empty.getByText('Não há solicitações aguardando a sua resposta.', { exact: true }).isVisible())
  check('AC-08 vazio mostra o aviso do dia zerado', await empty.getByLabel(/^Nenhuma nova solicitação hoje\./).isVisible())
  await shot(empty, 'solicitacoes-vazio')
  await empty.context().close()
} catch (error) {
  run.fail(error)
} finally {
  await cleanup().catch(() => {})
  await run.finish(browser)
}
