// Plano 036 — deslocamento estimado e teto diário como aviso de possível conflito para o profissional.
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { petBody } from './tutor-pet-fixture.mjs'
import {
  apiUrl, evidenceFile, fillServiceAddress, fixtures, gateRoute, launchBrowser, loginProfessional, loginTutor, openAccount, openPage,
  saveScreenshot, startRun,
} from './harness.mjs'
import { color } from './tokens.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const plan = '036-bloqueio-agenda'
const run = startRun({ command: 'node e2e/agenda-bloqueio.mjs', evidence: evidenceFile(plan, 'agenda-bloqueio.log') })
const { check } = run
const base = `${apiUrl}/api/v1`
const SEED_PROVIDER = '10000000-0000-4000-8000-000000000003'
const providerId = randomUUID(), tutorId = randomUUID(), professionalId = randomUUID(), offerId = randomUUID()
const suffix = randomUUID()
const tutorEmail = `bloqueio-ui-${suffix}@mygroomer.test`, providerEmail = `bloqueio-pro-${suffix}@mygroomer.test`
const professionalName = 'Profissional de deslocamento e agenda pet em domicílio'
const shotDir = path.dirname(evidenceFile(plan, 'ui-review/x.png'))
let browser, guarded = false, tutorToken, providerToken, pet, seedSnapshot
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const addDays = (date, days) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10) }
const openDate = addDays(today, 3), otherDate = addDays(today, 4)
const dayLabel = date => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`))
const clock = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const at = (date, hhmm) => new Date(`${date}T${hhmm}:00-03:00`).toISOString()
const WARNING_SURFACE = color.feedback.warningSurface

// Mesma regra da API (travel-estimate.ts), repetida aqui para o spec conferir o número devolvido.
const distanceKm = (a, b) => {
  const rad = d => d * Math.PI / 180
  const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}
const estimate = (km, mode) => {
  const p = mode === 'vehicle' ? { speed: 25, fixed: 5 } : { speed: 15, fixed: 10 }
  const raw = km * 1.4 / p.speed * 60 + p.fixed
  return Math.min(240, Math.max(10, Math.ceil(Math.round(raw * 100) / 100 / 5) * 5))
}

async function request(route, method = 'GET', body, token = tutorToken) {
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) })
  const raw = await response.text()
  const result = raw ? JSON.parse(raw) : {}
  if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${JSON.stringify(result)}`)
  return result
}
const slotsFor = (date, coords) => request(`/bookings/slots?provider_service_id=${offerId}&pet_id=${pet.id}&date=${date}${coords ? `&customer_latitude=${coords.latitude}&customer_longitude=${coords.longitude}` : ''}`)
const shot = async (page, name, locator) => {
  if (locator) await locator.scrollIntoViewIfNeeded()
  await saveScreenshot(page, path.join(shotDir, `bloqueio-${name}.png`))
}
const gridTexts = page => page.getByRole('button', { name: /^\d\d:\d\d$/ }).allTextContents()
async function showDay(page, date) {
  const other = date === openDate ? otherDate : openDate
  await page.getByRole('radio', { name: dayLabel(other), exact: true }).click()
  await page.getByText(/Duração: 60 min/).or(page.getByText('Nenhum horário disponível', { exact: true })).first().waitFor({ timeout: 15000 })
  await page.getByRole('radio', { name: dayLabel(date), exact: true }).click()
  await page.getByText(/Duração: 60 min/).or(page.getByText('Nenhum horário disponível', { exact: true })).first().waitFor({ timeout: 15000 })
}
async function insertBooking(scheduledAt, duration, status = 'confirmed') {
  const id = randomUUID()
  await pool.query(`INSERT INTO bookings(id, customer_id, pet_id, provider_service_id, scheduled_at, customer_location, booking_status, duration_minutes, service_price, travel_minutes)
    VALUES ($1,$2,$3,$4,$5,'Endereço fictício — teste 036',$7,$6,80,30)`, [id, tutorId, pet.id, offerId, scheduledAt, duration, status])
  return id
}

async function setup() {
  const db = new URL(process.env.DATABASE_URL)
  if (process.env.LOCAL_TEST_MODE !== 'true' || !['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) || !/^\/mygroomer_e2e(?:_[1-9]\d?)?$/.test(db.pathname)) throw new Error('Recusando banco fora do ambiente local')
  guarded = true
  for (const [id, email, name, source] of [[tutorId, tutorEmail, 'Tutor deslocamento', 'tutor@email.com'], [professionalId, providerEmail, professionalName, 'groomer@email.com']]) {
    await pool.query(`INSERT INTO users(id,name,email,password,role,email_verified_at,phone_number,address)
      SELECT $1,$2,$3,password,role,NOW(),phone_number,address FROM users WHERE email=$4`, [id, name, email, source])
  }
  await pool.query(`INSERT INTO providers(id,user_id,is_verified,base_address,base_latitude,base_longitude,radius_km,travel_gap_minutes,manual_fit,travel_mode)
    SELECT $1,$2,true,base_address,base_latitude,base_longitude,radius_km,30,false,'vehicle' FROM providers WHERE id=$3`, [providerId, professionalId, SEED_PROVIDER])
  await pool.query(`INSERT INTO provider_professional_types(provider_id,professional_type_id)
    SELECT $1,professional_type_id FROM provider_professional_types WHERE provider_id=$2`, [providerId, SEED_PROVIDER])
  await pool.query(`INSERT INTO provider_services(id,provider_id,service_id,price,is_active,professional_type_id,description,price_small,price_medium,price_large,duration_small_minutes,duration_medium_minutes,duration_large_minutes)
    SELECT $1,$2,service_id,80,true,professional_type_id,'Banho para teste de deslocamento',80,100,120,60,90,120 FROM provider_services WHERE id='10000000-0000-4000-8000-000000000010'`, [offerId, providerId])
  tutorToken = (await request('/auth/login', 'POST', { email: tutorEmail, password: 'admin' }, null)).token
  providerToken = (await request('/auth/login', 'POST', { email: providerEmail, password: 'admin' }, null)).token
  const days = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(key => [key, { enabled: true, start: '09:00', end: '18:00', break_start: '12:00', break_end: '13:00' }]))
  await request('/providers/weekly-availability', 'PUT', { days, travel_gap_minutes: 30, manual_fit: false }, providerToken)
  pet = (await request('/pets', 'POST', petBody({ name: 'Luna deslocamento', size: 'small', age_years: 3 }))).data
  const baseRow = (await pool.query('SELECT base_latitude, base_longitude FROM providers WHERE id=$1', [providerId])).rows[0]
  seedSnapshot = (await pool.query('SELECT travel_mode FROM providers WHERE id=$1', [SEED_PROVIDER])).rows[0]
  mkdirSync(shotDir, { recursive: true })
  return { latitude: Number(baseRow.base_latitude), longitude: Number(baseRow.base_longitude) }
}

async function openBooking(page) {
  await loginTutor(page, { email: tutorEmail, password: 'admin' })
  await page.getByRole('button', { name: 'Buscar um serviço' }).click()
  await fillServiceAddress(page, 'Avenida Paulista, São Paulo')
  await page.getByRole('button', { name: new RegExp(professionalName) }).click()
  await page.getByRole('radio', { name: /^Banho, A partir de/ }).click()
  await page.getByRole('button', { name: 'Agendar serviço', exact: true }).click()
  await page.getByText('Escolha um horário', { exact: true }).waitFor()
}

async function tutorFlow(providerBase) {
  const page = await openPage(browser)
  const gate = { fail: false, delayMs: 0 }
  await gateRoute(page, '**/api/v1/bookings/slots?**', gate)
  await openBooking(page)
  await page.getByRole('radio', { name: dayLabel(otherDate), exact: true }).click()
  const slotRequest = page.waitForRequest(req => req.url().includes('/api/v1/bookings/slots?') && req.url().includes(`date=${openDate}`))
  gate.delayMs = 1800
  const petChoice = page.getByRole('radio', { name: /^Luna deslocamento/ })
  if (await petChoice.count()) await petChoice.click()
  await page.getByRole('radio', { name: dayLabel(openDate), exact: true }).click()
  await page.getByText('Buscando horários…', { exact: true }).waitFor()
  check('AC-ui carregando visível no seletor', await page.getByText('Buscando horários…', { exact: true }).isVisible())
  await shot(page, 'carregando-390')
  gate.delayMs = 0
  const url = new URL((await slotRequest).url())
  const coords = { latitude: Number(url.searchParams.get('customer_latitude')), longitude: Number(url.searchParams.get('customer_longitude')) }
  check('AC-01 a busca de horários envia as coordenadas do endereço', Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude) && url.searchParams.has('customer_latitude'), url.search)
  await page.getByText(/Duração: 60 min/).waitFor({ timeout: 15000 })

  const withCoords = (await slotsFor(openDate, coords)).data
  const fallback = (await slotsFor(openDate)).data
  const expectedTravel = estimate(distanceKm(providerBase, coords), 'vehicle')
  check('AC-01 ida e volta estimadas pela distância e pelo veículo', withCoords.travel_minutes === expectedTravel, `api=${withCoords.travel_minutes} esperado=${expectedTravel}`)
  check('AC-01 sem endereço vale o tempo padrão da rotina', fallback.travel_minutes === 30)
  const grid = await gridTexts(page)
  check('AC-02 a estimativa não tira horários: grade igual à da rotina', JSON.stringify(withCoords.slots) === JSON.stringify(fallback.slots) && JSON.stringify(grid) === JSON.stringify(fallback.slots.map(clock)), `grade=${grid.join(',')}`)
  check('AC-02 a grade segue a rotina (início da jornada e 30 min entre atendimentos)', grid[0] === '09:00' && grid.includes('10:30'), `grade=${grid.join(',')}`)
  await shot(page, 'grade-390', page.getByText('Horários disponíveis · Brasília', { exact: true }))

  // AC-04: bloqueio manual continua tirando o horário.
  const first = withCoords.slots[0]
  const manual = (await request('/providers/agenda-blocks', 'POST', { starts_at: first, ends_at: new Date(new Date(first).getTime() + 60 * 60000).toISOString() }, providerToken)).data
  await showDay(page, openDate)
  check('AC-04 horário bloqueado pelo groomer não aparece', await page.getByRole('button', { name: clock(first), exact: true }).count() === 0)
  await request(`/providers/agenda-blocks/${manual.id}`, 'DELETE', undefined, providerToken)
  await showDay(page, openDate)

  // AC-05: outro atendimento ocupa o horário entre a escolha e o envio.
  await page.getByRole('button', { name: clock(first), exact: true }).click()
  await page.getByRole('button', { name: 'Revisar solicitação' }).click()
  await page.getByText('Resumo do agendamento', { exact: true }).waitFor()
  await page.getByLabel(/^Data: /).waitFor()
  const conflict = await insertBooking(new Date(new Date(first).getTime() + 30 * 60000).toISOString(), 60)
  const send = page.getByRole('button', { name: 'Solicitar agendamento', exact: true })
  const refusedWait = page.waitForResponse(res => res.request().method() === 'POST' && res.url().endsWith('/bookings'))
  await send.click()
  const refused = await refusedWait
  await page.getByText('Este horário não está mais disponível. Escolha outro horário.', { exact: true }).waitFor()
  const stored = await pool.query("SELECT count(*)::int AS total FROM bookings WHERE provider_service_id=$1 AND booking_status='pending_confirmation'", [offerId])
  check('AC-05 envio revalida o horário e não grava a solicitação', refused.status() === 409 && stored.rows[0].total === 0)
  await shot(page, 'recusa-409-390', page.getByText('Este horário não está mais disponível. Escolha outro horário.', { exact: true }))
  await pool.query('DELETE FROM bookings WHERE id=$1', [conflict])
  await page.getByRole('button', { name: 'Voltar', exact: true }).last().click()
  await page.getByText('Escolha um horário', { exact: true }).waitFor()

  // AC-ui: erro com recuperação.
  gate.fail = true
  await page.getByRole('radio', { name: dayLabel(otherDate), exact: true }).click()
  await page.getByRole('button', { name: 'Atualizar horários', exact: true }).waitFor()
  check('AC-ui erro dos horários oferece nova tentativa', await page.getByRole('button', { name: 'Revisar solicitação' }).isDisabled())
  await shot(page, 'erro-390', page.getByRole('button', { name: 'Atualizar horários', exact: true }))
  gate.fail = false
  await page.getByRole('button', { name: 'Atualizar horários', exact: true }).click()
  await page.getByText(/Duração: 60 min/).waitFor({ timeout: 15000 })

  // Pedido enviado com o deslocamento gravado; o tutor não vê aviso de conflito.
  await showDay(page, openDate)
  await page.getByRole('button', { name: clock(first), exact: true }).click()
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui 320 px sem rolagem horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await shot(page, 'grade-320', page.getByText('Horários disponíveis · Brasília', { exact: true }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot(page, 'grade-1440', page.getByText('Horários disponíveis · Brasília', { exact: true }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Revisar solicitação' }).click()
  await page.getByText('Resumo do agendamento', { exact: true }).waitFor()
  await page.getByLabel(/^Data: /).waitFor()
  const createdWait = page.waitForResponse(res => res.request().method() === 'POST' && res.url().endsWith('/bookings'))
  await page.getByRole('button', { name: 'Solicitar agendamento', exact: true }).click()
  const created = await createdWait
  const body = await created.json()
  await page.getByLabel('Status: Aguardando confirmação', { exact: true }).waitFor({ timeout: 15000 })
  const saved = await pool.query('SELECT travel_minutes FROM bookings WHERE id=$1', [body.data.booking.id])
  check('AC-01 a solicitação grava o deslocamento estimado', created.status() === 201 && saved.rows[0].travel_minutes === expectedTravel, `gravado=${saved.rows[0]?.travel_minutes}`)
  const tutorDetail = await request(`/bookings/${body.data.booking.id}`)
  check('AC-03 o tutor não recebe aviso de conflito', tutorDetail.data.schedule_warnings === undefined && await page.getByText('Possível conflito na agenda', { exact: true }).count() === 0)
  await page.context().close()
  return { requestId: body.data.booking.id, first }
}

// AC-03 (revisão de 08/12): deslocamento apertado e teto de 12 h viram aviso para o profissional, sem bloquear.
async function requestsFlow({ requestId, first }) {
  const neighborAt = new Date(new Date(first).getTime() + 90 * 60000).toISOString()
  const neighbor = await insertBooking(neighborAt, 60, 'pending_confirmation')
  const page = await openPage(browser)
  await loginProfessional(page, { email: providerEmail, password: 'admin' })
  const openRequests = async () => {
    await page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true })).first().click()
    await page.getByText('Solicitações recebidas', { exact: true }).waitFor({ timeout: 15000 })
  }
  await openRequests()
  const card = page.getByRole('article', { name: new RegExp(`^Solicitação de Luna deslocamento, .*${clock(neighborAt)}`) })
  await card.getByTestId('request-card-conflict').waitFor({ timeout: 15000 })
  const travelLine = `O deslocamento pode não dar tempo por causa do atendimento das ${clock(first)}.`
  check('AC-03 cartão pendente avisa deslocamento apertado com o vizinho', await card.getByText(travelLine, { exact: true }).isVisible())
  const firstCard = page.getByRole('article', { name: new RegExp(`^Solicitação de Luna deslocamento, .*${clock(first)}`) })
  check('AC-03 o vizinho também recebe o aviso', await firstCard.getByText(`O deslocamento pode não dar tempo por causa do atendimento das ${clock(neighborAt)}.`, { exact: true }).isVisible())
  const noticeBox = await card.getByTestId('request-card-conflict').evaluate(el => {
    const style = getComputedStyle(el)
    return { background: style.backgroundColor }
  })
  check('AC-ui aviso usa a superfície de alerta do DS', noticeBox.background === WARNING_SURFACE, JSON.stringify(noticeBox))
  check('AC-03 o aviso não bloqueia: Aceitar e Recusar seguem ativos', await card.getByRole('button', { name: /^Aceitar solicitação/ }).isEnabled() && await card.getByRole('button', { name: /^Recusar solicitação/ }).isEnabled())
  await shot(page, 'pedido-aviso-390', card)

  // Teto: um atendimento longo no mesmo dia leva a soma acima de 12 h.
  const longDay = await insertBooking(at(openDate, '18:30'), 480)
  await page.reload()
  await openRequests()
  await card.getByText(/^Com este atendimento, o dia soma \d+\u00a0h(\u00a0\d\d)? de agenda com deslocamentos, acima de 12\u00a0h\.$/).waitFor({ timeout: 15000 })
  check('AC-03 acima de 12 h o cartão avisa o teto do dia', true)
  await shot(page, 'pedido-teto-390', card)
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui aviso no cartão sem rolagem horizontal em 320', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await card.scrollIntoViewIfNeeded()
  const buttonsIn = await Promise.all([/^Recusar solicitação/, /^Aceitar solicitação/].map(async name => {
    const button = card.getByRole('button', { name })
    const [box, cardBox] = [await button.boundingBox(), await card.boundingBox()]
    return Boolean(box && cardBox && box.width > 0 && box.x >= cardBox.x && box.x + box.width <= cardBox.x + cardBox.width + 1)
  }))
  check('AC-ui em 320 o cartão com aviso mostra Recusar e Aceitar', buttonsIn.every(Boolean), JSON.stringify(buttonsIn))
  await shot(page, 'pedido-aviso-320', card)
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot(page, 'pedido-aviso-1440', card)
  await page.setViewportSize({ width: 390, height: 844 })

  // Detalhe do pedido: o mesmo aviso acima das ações.
  await card.getByRole('button', { name: /^Abrir ficha de Luna deslocamento/ }).click()
  await page.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
  await page.getByText('Detalhes do agendamento', { exact: true }).waitFor({ timeout: 15000 })
  const detailNotice = page.getByTestId('booking-detail-conflict')
  await detailNotice.waitFor({ timeout: 15000 })
  check('AC-03 detalhe mostra deslocamento e teto', await detailNotice.getByText(travelLine, { exact: true }).isVisible() && await detailNotice.getByText(/^Com este atendimento, o dia soma/).isVisible())
  await shot(page, 'detalhe-aviso-390', detailNotice)

  // Aceitar com aviso funciona; o aviso continua enquanto houver chance de conflito.
  const acceptWait = page.waitForResponse(res => res.request().method() === 'PATCH' && res.url().includes(`/bookings/${neighbor}/status`))
  await page.getByRole('button', { name: 'Aceitar agendamento', exact: true }).click()
  const accepted = await acceptWait
  check('AC-03 o profissional aceita o pedido mesmo com aviso', accepted.status() === 200)
  const afterAccept = await request(`/bookings/${neighbor}`, 'GET', undefined, providerToken)
  check('AC-03 o atendimento aceito mantém o aviso', (afterAccept.data.schedule_warnings ?? []).some(item => item.kind === 'travel'))
  // Depois de aceitar, a tela volta para a ficha; a aba leva de volta à lista.
  await openRequests()
  await page.getByRole('tab', { name: 'Aceitas', exact: true }).click()
  const acceptedCard = page.getByRole('article', { name: new RegExp(`^Solicitação de Luna deslocamento, .*${clock(neighborAt)}`) })
  await acceptedCard.getByTestId('request-card-conflict').waitFor({ timeout: 15000 })
  check('AC-03 a aba Aceitas mostra o aviso no atendimento aceito', await acceptedCard.getByText(travelLine, { exact: true }).isVisible())
  await shot(page, 'aceita-aviso-390', acceptedCard)

  // Agenda: o cartão sinaliza o conflito e o detalhe explica.
  await page.getByRole('tab', { name: 'Agenda', exact: true }).or(page.getByRole('button', { name: 'Agenda', exact: true })).first().click()
  await page.getByText('Agenda do profissional', { exact: true }).waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  const agendaCard = page.getByRole('button', { name: new RegExp(`^${clock(neighborAt)}, Luna deslocamento, .*, possível conflito na agenda$`) })
  await agendaCard.waitFor({ timeout: 15000 })
  check('AC-03 o cartão da agenda sinaliza possível conflito', await agendaCard.getByTestId('agenda-card-conflict').isVisible())
  await shot(page, 'agenda-aviso-390', agendaCard)
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui agenda com aviso sem rolagem horizontal em 320', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await shot(page, 'agenda-aviso-320', agendaCard)
  await page.setViewportSize({ width: 390, height: 844 })
  await agendaCard.click()
  await page.getByText('Detalhes do agendamento', { exact: true }).waitFor({ timeout: 15000 })
  await page.getByTestId('booking-detail-conflict').waitFor({ timeout: 15000 })
  check('AC-03 o detalhe do atendimento aceito explica o aviso', await page.getByTestId('booking-detail-conflict').getByText(travelLine, { exact: true }).isVisible())
  await shot(page, 'detalhe-aceito-aviso-390', page.getByTestId('booking-detail-conflict'))

  // Sem o vizinho e sem o dia longo, a chance de conflito acaba e o aviso some.
  await pool.query("UPDATE bookings SET booking_status='cancelled' WHERE id=$1", [requestId])
  await pool.query('DELETE FROM bookings WHERE id=$1', [longDay])
  await page.getByRole('button', { name: 'Voltar', exact: true }).first().click()
  await page.getByText('Agenda do profissional', { exact: true }).waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: new RegExp(`^${clock(neighborAt)}, Luna deslocamento, `) }).click()
  await page.getByText('Detalhes do agendamento', { exact: true }).waitFor({ timeout: 15000 })
  await page.getByTestId('booking-detail-conflict').waitFor({ state: 'detached', timeout: 15000 })
  check('AC-03 sem chance de conflito o aviso some', await page.getByTestId('booking-detail-conflict').count() === 0)
  await pool.query('DELETE FROM bookings WHERE id=$1', [neighbor])
  await page.context().close()
}

// Com a rotina já publicada, a rotina abre pelo perfil público (Conta → Perfil público → Editar horários).
async function openAvailability(page) {
  await openAccount(page)
  await page.getByRole('button', { name: 'Perfil público' }).click()
  await page.getByText('Descrição', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Editar horários' }).filter({ visible: true }).first().click()
}

async function professionalFlow() {
  const page = await openPage(browser)
  await loginProfessional(page, fixtures.groomer)
  await openAvailability(page)
  const group = page.getByRole('radiogroup', { name: 'Como você chega ao tutor' })
  await group.waitFor({ timeout: 15000 })
  check('AC-ui rotina oferece veículo, transporte público e tempo fixo', await group.getByRole('radio').count() === 3)
  await page.getByRole('radio', { name: 'Transporte público', exact: true }).click()
  await page.getByText('Ônibus ou metrô: cerca de 15 km/h, mais 10 minutos de espera e caminhada.', { exact: true }).waitFor()
  check('AC-ui a rotina explica que o meio só gera aviso', await page.getByText('Pela distância até o endereço, avisamos quando um pedido pode apertar sua agenda.', { exact: true }).isVisible())
  check('AC-ui escolha mostra a regra da estimativa', await page.getByRole('radio', { name: 'Transporte público, selecionado', exact: true }).count() === 1)
  const chip = page.getByRole('radio', { name: 'Transporte público, selecionado', exact: true })
  const clipped = await chip.evaluate(el => [...el.querySelectorAll('*')].some(node => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible'))
  check('AC-ui rótulo do meio de transporte sem corte em 390', !clipped)
  // O seed e2e deixa o groomer sem tempo padrão; a rotina exige um para salvar.
  await page.getByRole('radio', { name: '30 minutos', exact: true }).click()
  await shot(page, 'rotina-transporte-390', page.getByTestId('availability-travel-mode'))
  const saveWait = page.waitForResponse(res => res.request().method() === 'PUT' && res.url().endsWith('/providers/weekly-availability'))
  await page.getByRole('button', { name: 'Salvar', exact: true }).filter({ visible: true }).last().click()
  const saved = await saveWait
  await page.getByText('Horários de atendimento', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  const stored = await pool.query('SELECT travel_mode FROM providers WHERE id=$1', [SEED_PROVIDER])
  check('AC-01 o meio de transporte fica salvo na rotina', saved.status() === 200 && stored.rows[0].travel_mode === 'public_transport')
  await page.getByRole('button', { name: 'Editar horários' }).filter({ visible: true }).first().click()
  await page.getByRole('radio', { name: 'Transporte público, selecionado', exact: true }).waitFor({ timeout: 15000 })
  check('AC-01 reabrir a rotina mantém o meio escolhido', true)
  await page.setViewportSize({ width: 320, height: 844 })
  const narrowClipped = await page.getByRole('radio', { name: 'Transporte público, selecionado', exact: true }).evaluate(el => [...el.querySelectorAll('*')].some(node => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible'))
  check('AC-ui rótulo sem corte e sem rolagem horizontal em 320', !narrowClipped && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await shot(page, 'rotina-transporte-320', page.getByTestId('availability-travel-mode'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot(page, 'rotina-transporte-1440', page.getByTestId('availability-travel-mode'))
  await page.context().close()
}

async function execute() {
  const providerBase = await setup()
  browser = await launchBrowser()
  if (!process.env.E2E_ONLY_PRO) await requestsFlow(await tutorFlow(providerBase))
  await professionalFlow()
}

try { await execute() } catch (error) { run.fail(error) } finally {
  if (browser) await browser.close()
  try {
    if (guarded) {
      await pool.query('DELETE FROM bookings WHERE provider_service_id=$1', [offerId])
      await pool.query('DELETE FROM provider_agenda_blocks WHERE provider_id=$1', [providerId])
      await pool.query('DELETE FROM pets WHERE owner_id=$1', [tutorId])
      await pool.query('DELETE FROM customer_addresses WHERE customer_id=$1', [tutorId])
      await pool.query('DELETE FROM provider_professional_types WHERE provider_id=$1', [providerId])
      await pool.query('DELETE FROM provider_services WHERE provider_id=$1', [providerId])
      await pool.query('DELETE FROM provider_weekdays WHERE provider_id=$1', [providerId])
      await pool.query('DELETE FROM providers WHERE id=$1', [providerId])
      await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[tutorId, professionalId]])
      if (seedSnapshot) await pool.query('UPDATE providers SET travel_mode=$2 WHERE id=$1', [SEED_PROVIDER, seedSnapshot.travel_mode])
    }
  } catch (error) { run.fail(error) }
  await pool.end()
  await run.finish()
}
