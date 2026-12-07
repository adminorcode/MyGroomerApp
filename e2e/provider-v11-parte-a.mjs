import { apiUrl, evidenceFile, fixtures, launchBrowser, loginProfessional, openAccount, openPage, saveScreenshot, startRun } from './harness.mjs'

// Plano 057, parte A: capturas atuais de cada quadro do canvas (390 × 844 e 1440 × 900) e AC-09
// (sem rolagem horizontal, sem texto cortado e a barra de cinco abas sem cortar rótulos).
const plan = '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/provider-v11-parte-a.mjs',
  evidence: evidenceFile(plan, 'provider-v11-parte-a.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))
// D-NAV-02: Rendimentos saiu das abas (linha na Conta); a Conta virou aba visível.
const TABS = ['Agenda', 'Solicitações', 'Serviços', 'Mensagens', 'Conta']

// Espera a folha parar de deslizar antes de capturar.
async function settle(locator) {
  let previous = null
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const box = await locator.boundingBox()
    if (box && previous && Math.abs(box.y - previous.y) < 0.5) return
    previous = box
    await new Promise(resolve => setTimeout(resolve, 150))
  }
}

// Texto truncado: elemento folha visível cujo conteúdo excede a caixa (reticências ou corte).
async function clippedTexts(page) {
  return page.evaluate(() => [...document.querySelectorAll('div, span')]
    .filter(el => el.children.length === 0 && (el.textContent || '').trim() && el.getClientRects().length > 0)
    .filter(el => {
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) return false
      return (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible') || cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1
    })
    .map(el => el.textContent.trim()).slice(0, 5))
}

async function layout(page, frame, size) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check(`AC-09 ${frame} ${size} sem rolagem horizontal`, overflow <= 1, String(overflow))
  const clipped = await clippedTexts(page)
  check(`AC-09 ${frame} ${size} sem texto cortado`, clipped.length === 0, clipped.join(' | '))
}

async function tabBar(page, size) {
  const result = await page.getByRole('tab').evaluateAll((nodes, names) => nodes
    .filter(node => names.includes(node.getAttribute('aria-label') ?? '') || names.some(name => (node.textContent ?? '').trim() === name))
    .map(node => {
      const label = [...node.querySelectorAll('div, span')].find(el => el.children.length === 0 && (el.textContent ?? '').trim())
      const box = node.getBoundingClientRect()
      return {
        name: (label?.textContent ?? '').trim(),
        fits: label ? label.scrollWidth <= label.clientWidth + 1 : false,
        inside: box.left >= 0 && box.right <= window.innerWidth + 1,
      }
    }), TABS)
  const names = result.map(item => item.name)
  check(`AC-09 barra de cinco abas ${size} mostra os cinco rótulos`, TABS.every(name => names.includes(name)), names.join(','))
  check(`AC-09 barra de cinco abas ${size} sem rótulo cortado`, result.length >= 5 && result.every(item => item.fits && item.inside), JSON.stringify(result))
}

async function frames(browser, viewport) {
  const size = viewport === 'mobile' ? '390' : 'desktop'
  const page = await openPage(browser, { viewport })
  await loginProfessional(page)
  await page.getByText(/^atendimentos? hoje$/).first().waitFor({ timeout: 20000 })
  await tabBar(page, size)
  await layout(page, 'agenda', size)
  await shot(page, `agenda-${size}`)

  await page.getByRole('button', { name: 'Bloquear horário', exact: true }).click()
  const blockTitle = page.getByRole('heading', { name: 'Bloquear horário', exact: true })
  await settle(blockTitle)
  await layout(page, 'bloquear-horario', size)
  await shot(page, `bloquear-horario-${size}`)
  await page.getByRole('button', { name: 'Fechar', exact: true }).click()
  await blockTitle.waitFor({ state: 'hidden' })

  await page.getByRole('tab', { name: 'Solicitações', exact: true }).first().click()
  const open = page.getByRole('button', { name: /^Abrir ficha de Josefino/ }).first()
  await open.waitFor({ timeout: 20000 })
  await layout(page, 'solicitacoes', size)
  await shot(page, `solicitacoes-${size}`)

  await open.click()
  await page.getByRole('group', { name: 'Saúde e cuidados', exact: true }).last().waitFor({ timeout: 20000 })
  await layout(page, 'ficha', size)
  await shot(page, `ficha-${size}`)
  await page.getByRole('group', { name: 'Saúde e cuidados', exact: true }).last().scrollIntoViewIfNeeded()
  await shot(page, `ficha-saude-${size}`)
  await page.getByRole('group', { name: 'Histórico', exact: true }).last().scrollIntoViewIfNeeded()
  await shot(page, `ficha-notas-historico-${size}`)

  await page.getByRole('button', { name: 'Ver agendamento', exact: true }).last().click()
  await page.getByRole('group', { name: 'Saúde e cuidados', exact: true }).last().waitFor({ timeout: 20000 })
  await page.getByTestId('pet-care-section').last().waitFor({ timeout: 20000 })
  await layout(page, 'detalhe', size)
  await shot(page, `detalhe-${size}`)
  await page.getByRole('group', { name: 'Saúde e cuidados', exact: true }).last().scrollIntoViewIfNeeded()
  await shot(page, `detalhe-saude-${size}`)

  await page.getByRole('button', { name: 'Propor outro horário', exact: true }).last().click()
  const rescheduleTitle = page.getByRole('heading', { name: 'Reagendar atendimento', exact: true })
  await settle(rescheduleTitle)
  await page.getByRole('progressbar', { name: 'Carregando horários disponíveis' }).waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await layout(page, 'reagendar', size)
  await shot(page, `reagendar-${size}`)
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await rescheduleTitle.waitFor({ state: 'hidden' })

  await openAccount(page)
  await page.getByTestId('profile-earnings-row').filter({ visible: true }).first().click()
  await page.getByTestId('earnings-summary').filter({ visible: true }).waitFor({ timeout: 20000 })
  await layout(page, 'rendimentos', size)
  await shot(page, `rendimentos-${size}`)
  await page.context().close()
}

async function request(route, method = 'GET', body, token) {
  const response = await fetch(`${apiUrl}/api/v1${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const raw = await response.text()
  const result = raw ? JSON.parse(raw) : {}
  if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${raw}`)
  return result
}

// Solicitação pendente do Josefino (pet migrado do 054) para a ficha e o detalhe mostrarem cuidados reais.
// O preload recria o banco mygroomer_e2e antes de cada execução; o finally cancela a solicitação.
let bookingId = null
let providerToken = null
async function setup() {
  const tutorToken = (await request('/auth/login', 'POST', fixtures.tutor)).token
  providerToken = (await request('/auth/login', 'POST', fixtures.groomer)).token
  const day = { enabled: true, start: '08:00', end: '21:00', break_start: null, break_end: null }
  await request('/providers/weekly-availability', 'PUT', { days: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }, travel_gap_minutes: 15, manual_fit: false }, providerToken)
  const pet = (await request('/pets', 'GET', undefined, tutorToken)).data.find(item => item.name === 'Josefino')
  const offer = (await request('/providers?limit=20', 'GET', undefined, providerToken)).data.find(item => item.is_active && item.service_name === 'Banho')
  const location = (await request('/providers/service-location', 'GET', undefined, providerToken)).data
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
  for (let days = 2; days <= 10 && !bookingId; days += 1) {
    const date = format.format(new Date(Date.now() + days * 86400000))
    const slots = (await request(`/bookings/slots?provider_service_id=${offer.id}&pet_id=${pet.id}&date=${date}`, 'GET', undefined, tutorToken)).data.slots
    if (!slots[0]) continue
    const created = await request('/bookings', 'POST', {
      pet_id: pet.id,
      provider_service_id: offer.id,
      scheduled_at: slots[0],
      customer_location: location.address,
      customer_latitude: Number(location.latitude),
      customer_longitude: Number(location.longitude),
    }, tutorToken)
    bookingId = created.data.booking.id
  }
  if (!bookingId) throw new Error('Sem horário para a solicitação do Josefino')
}

let browser
try {
  await setup()
  browser = await launchBrowser()
  await frames(browser, 'mobile')
  await frames(browser, 'desktop')
} catch (error) {
  run.fail(error)
} finally {
  if (bookingId) await request(`/bookings/${bookingId}/status`, 'PATCH', { booking_status: 'cancelled' }, providerToken).catch(() => {})
  await run.finish(browser)
}
