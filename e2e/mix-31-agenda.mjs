import { evidenceFile, fixtures, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun, apiUrl } from './harness.mjs'

const plan = '027-mistura-acolhedora-editorial'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-31-agenda.mjs',
  evidence: evidenceFile(plan, 'mix-31-agenda.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))
const base = `${apiUrl}/api/v1`

// v1.1 (plano 057): cores dos tokens medidas no navegador.
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary #492F35: seleção D-04 e horário
const SUPPORT_SUBTLE = 'rgb(207, 234, 232)' // surface.supportSubtle #CFEAE8: resumo do dia
const SUPPORT_STRONG = 'rgb(0, 98, 95)' // support.strong #00625F: números do resumo
const LINK = 'rgb(176, 18, 86)' // action.link #B01256: Filtrar e Bloquear horário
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
const clock = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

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

// Cria um atendimento futuro no mesmo mês, para a visão Mês mostrar um cartão de agenda.
async function createAppointment() {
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
    return slots[0]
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
    const label = box.querySelector('div[dir], div:not(:has(*))') ?? box.lastElementChild ?? box
    const cs = getComputedStyle(box)
    return {
      selected: element.getAttribute('aria-selected'),
      background: cs.backgroundColor,
      border: cs.borderTopColor,
      borderWidth: cs.borderTopWidth,
      family: getComputedStyle(label).fontFamily,
    }
  })
}

async function styleOf(locator) {
  return locator.evaluate(element => {
    const cs = getComputedStyle(element)
    return {
      background: cs.backgroundColor,
      color: cs.color,
      border: cs.borderTopColor,
      selected: element.getAttribute('aria-selected'),
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      textOverflow: cs.textOverflow,
    }
  })
}

let browser
try {
  await setup()
  const slot = await createAppointment()
  const time = clock(slot)
  const petName = pet.name
  browser = await launchBrowser()

  // --- Hoje (visão padrão) ---
  const page = await openPage(browser)
  await loginProfessional(page)
  const title = page.getByText('Agenda do profissional', { exact: true })
  await title.waitFor({ timeout: 20000 })
  await page.getByText(/^atendimentos? hoje$/).first().waitFor({ timeout: 20000 })

  // v1.1: título Nunito 800 sobre o canvas, sem faixa colorida.
  const titleStyle = await title.evaluate(element => ({ family: getComputedStyle(element).fontFamily, color: getComputedStyle(element).color }))
  check('AC-ui título da agenda em Nunito 800 e text.primary', /Nunito-ExtraBold/.test(titleStyle.family) && titleStyle.color === TEXT_PRIMARY, JSON.stringify(titleStyle))

  // Período: seleção D-04 (fundo branco, borda 2 px text.primary, texto 800).
  const hoje = await selectionOf(page.getByRole('button', { name: 'Hoje', exact: true }))
  check('AC-ui filtro Hoje selecionado segue a D-04', hoje.selected === 'true' && hoje.background === WHITE && hoje.borderWidth === '2px' && hoje.border === TEXT_PRIMARY && /ExtraBold/.test(hoje.family), JSON.stringify(hoje))
  const semana = await selectionOf(page.getByRole('button', { name: 'Semana', exact: true }))
  check('AC-ui filtro não selecionado: borda 1 px border.subtle e texto 600', semana.selected === 'false' && semana.borderWidth === '1px' && semana.background === WHITE && /SemiBold/.test(semana.family), JSON.stringify(semana))

  // Resumo do dia em supportSubtle com números em support.strong (canvas G-ProviderBookings).
  const kpiCaption = page.getByText(/^atendimentos? hoje$/).first()
  const kpiSurface = await surfaceOf(kpiCaption)
  check('AC-ui resumo do dia em surface.supportSubtle', kpiSurface === SUPPORT_SUBTLE, kpiSurface)
  const kpi = await styleOf(kpiCaption)
  check('AC-ui legenda do resumo em text.primary', kpi.color === TEXT_PRIMARY, kpi.color)
  const kpiNumber = kpiCaption.locator('xpath=preceding-sibling::*[1]')
  const kpiNumberStyle = await styleOf(kpiNumber)
  check('AC-ui número do resumo em support.strong', kpiNumberStyle.color === SUPPORT_STRONG, kpiNumberStyle.color)
  check('AC-ui número do resumo mantém 4,5:1 sobre supportSubtle', ratio(kpiNumberStyle.color, SUPPORT_SUBTLE) >= 4.5, ratio(kpiNumberStyle.color, SUPPORT_SUBTLE).toFixed(2))
  check('AC-08 resumo mostra solicitações pendentes', await page.getByText(/^solicitaç(ão|ões) pendentes? hoje$/).first().isVisible())
  const filterColor = await styleOf(page.getByRole('button', { name: 'Filtrar', exact: true }).getByText('Filtrar', { exact: true }))
  check('AC-ui Filtrar é botão terciário em action.link', filterColor.color === LINK, filterColor.color)
  const blockColor = await styleOf(page.getByRole('button', { name: 'Bloquear horário', exact: true }).getByText('Bloquear horário', { exact: true }))
  check('AC-ui Bloquear horário é botão secundário em action.link', blockColor.color === LINK, blockColor.color)
  await shot(page, 'agenda-hoje')

  // Filtro de status: seleção D-04.
  await page.getByRole('button', { name: 'Filtrar', exact: true }).click()
  await page.getByRole('button', { name: 'Pendente', exact: true }).click()
  const pendente = await selectionOf(page.getByRole('button', { name: 'Pendente', exact: true }))
  check('AC-08 filtro de status selecionado segue a D-04', pendente.selected === 'true' && pendente.borderWidth === '2px' && pendente.border === TEXT_PRIMARY, JSON.stringify(pendente))
  await page.getByRole('button', { name: 'Todos', exact: true }).click()

  // --- Mês: cartão com horário em Nunito 800 text.primary e "Pet · Serviço" sem truncar (AC-12) ---
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  const card = page.getByRole('button', { name: new RegExp(`^${escape(time)}, ${escape(petName)}`) }).first()
  await card.waitFor({ timeout: 15000 })
  check('AC-08 resumo do dia fica só na visão Hoje', await page.getByText(/^solicitaç(ão|ões) pendentes? hoje$/).count() === 0)
  const timeText = card.getByText(time, { exact: true }).first()
  const timeStyle = await styleOf(timeText)
  check('AC-ui coluna de horário em text.primary', timeStyle.color === TEXT_PRIMARY, timeStyle.color)
  const timeRatio = ratio(timeStyle.color, await surfaceOf(timeText))
  check('AC-09 horário sobre branco mantém 4,5:1 ou mais', timeRatio >= 4.5, `${timeRatio.toFixed(2)}:1`)
  const petStyle = await styleOf(card.getByText(new RegExp(`^${escape(petName)} · `)).first())
  check('AC-09 "Pet · Serviço" cabe inteiro sem reticências em 390 pt', petStyle.scrollWidth <= petStyle.clientWidth + 1 && petStyle.scrollHeight <= petStyle.clientHeight + 1 && petStyle.textOverflow !== 'ellipsis', JSON.stringify(petStyle))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('AC-09 agenda sem rolagem horizontal em 390 px', overflow <= 0, String(overflow))
  await shot(page, 'agenda-mes')

  // --- Carregando (AC-08): indicador com nome acessível ---
  const states = await openPage(browser)
  const gate = { fail: false, delayMs: 8000 }
  await gateRoute(states, '**/api/v1/providers/agenda?**', gate)
  await loginProfessional(states)
  await states.getByRole('progressbar', { name: 'Carregando agenda' }).waitFor({ timeout: 15000 })
  check('AC-08 carregando mostra indicador com nome acessível', await states.getByRole('progressbar', { name: 'Carregando agenda' }).isVisible())
  await shot(states, 'agenda-carregando')
  gate.delayMs = 0
  await states.getByRole('progressbar', { name: 'Carregando agenda' }).waitFor({ state: 'hidden', timeout: 20000 })
  await states.context().close()

  // --- Erro (AC-08): mensagem com texto e nova tentativa ---
  const failing = await openPage(browser)
  const failGate = { fail: true, delayMs: 0 }
  await gateRoute(failing, '**/api/v1/providers/agenda?**', failGate)
  await loginProfessional(failing)
  await failing.getByText('Não foi possível carregar a agenda.', { exact: true }).waitFor({ timeout: 15000 })
  check('AC-08 erro mostra a mensagem em texto', await failing.getByText('Não foi possível carregar a agenda.', { exact: true }).isVisible())
  check('AC-08 erro oferece tentar novamente', await failing.getByRole('button', { name: 'Tentar novamente', exact: true }).isVisible())
  await shot(failing, 'agenda-erro')
  failGate.fail = false
  await failing.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await failing.getByText('Não foi possível carregar a agenda.', { exact: true }).waitFor({ state: 'hidden', timeout: 20000 })
  check('AC-08 nova tentativa recupera a agenda', await failing.getByText('Não foi possível carregar a agenda.', { exact: true }).count() === 0)
  await failing.context().close()

  // --- Vazio (AC-08): período sem atendimentos, com ação de bloqueio ativa ---
  const empty = await openPage(browser)
  await empty.route('**/api/v1/providers/agenda?**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: { timezone: 'America/Sao_Paulo', appointments: [], blocks: [], manual_appointments: [] } }),
  }))
  await loginProfessional(empty)
  await empty.getByText('Não há atendimentos no período.', { exact: true }).waitFor({ timeout: 15000 })
  check('AC-08 vazio explica o período sem atendimentos', await empty.getByText('Não há atendimentos no período.', { exact: true }).isVisible())
  check('AC-08 vazio mantém Bloquear horário habilitado', await empty.getByRole('button', { name: 'Bloquear horário', exact: true }).isEnabled())
  await shot(empty, 'agenda-vazio')
  await empty.context().close()
} catch (error) {
  run.fail(error)
} finally {
  await cleanup().catch(() => {})
  await run.finish(browser)
}
