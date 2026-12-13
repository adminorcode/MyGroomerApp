// Plano 059: taxa de deslocamento visível ao tutor antes do pedido.
// Monta um profissional e um tutor próprios (clonados do seed) para não alterar as contas de demonstração.
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { petBody } from './tutor-pet-fixture.mjs'
import {
  evidenceFile,
  fillServiceAddress,
  gateRoute,
  launchBrowser,
  loginProfessional,
  loginTutor,
  openPage,
  saveScreenshot,
  startRun,
} from './harness.mjs'
import { apiUrl } from './harness.mjs'
import { color, font } from './tokens.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const PLAN = '059-taxa-deslocamento-tutor'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/taxa-deslocamento.mjs',
  evidence: evidenceFile(PLAN, 'taxa-deslocamento.log'),
})
const { check } = run
const base = `${apiUrl}/api/v1`
const seedProvider = '10000000-0000-4000-8000-000000000003'
const providerId = randomUUID(), tutorId = randomUUID(), professionalId = randomUUID(), offerId = randomUUID()
const suffix = randomUUID()
const tutorEmail = `fee-tutor-${suffix}@mygroomer.test`, providerEmail = `fee-pro-${suffix}@mygroomer.test`
const professionalName = 'Profissional da taxa de deslocamento'
const servicePrice = 80
let address = 'Avenida Paulista, São Paulo'
const shotDir = path.dirname(evidenceFile(PLAN, 'ui-review/x.png'))
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const addDays = (date, days) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10) }
const openDate = addDays(today, 2)
const dayLabel = date => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`))
const clock = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
const km = value => `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} km`
const norm = value => (value ?? '').replace(/\s+/g, ' ').trim()

let browser, guarded = false, tutorToken, providerToken, pet
const usedSlots = new Set()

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

// Também recoloca a base ~3,7 km ao norte da do seed: o Salvar da tela do profissional regrava a base
// com as coordenadas do endereço, que são as mesmas do endereço do tutor (distância 0).
const setFee = (mode, fixed = null, perKm = null) => pool.query(
  `UPDATE providers p SET travel_fee_mode=$2, travel_fee_fixed=$3, travel_fee_per_km=$4,
     base_latitude = s.base_latitude + (3.7 / 111.195), base_longitude = s.base_longitude
   FROM providers s WHERE p.id=$1 AND s.id=$5`,
  [providerId, mode, fixed, perKm, seedProvider],
)

async function freeSlot() {
  const data = (await request(`/bookings/slots?provider_service_id=${offerId}&pet_id=${pet.id}&date=${openDate}`)).data
  const iso = data.slots.find(value => !usedSlots.has(value)
    && [...usedSlots].every(used => Math.abs(new Date(used).getTime() - new Date(value).getTime()) >= 3 * 3600000))
  if (!iso) throw new Error('Sem horário livre para o próximo cenário')
  usedSlots.add(iso)
  return iso
}

async function shot(page, name, locator) {
  if (locator) await locator.scrollIntoViewIfNeeded().catch(() => {})
  await saveScreenshot(page, path.join(shotDir, `${name}.png`))
}

const label = (page, text) => page.locator(`[aria-label="${text.replace(/"/g, '\\"')}"]`).filter({ visible: true })
const ariaOf = locator => locator.first().getAttribute('aria-label').then(norm)
const noHorizontalScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const button = (page, name) => page.getByRole('button', { name, exact: true })
const disabled = locator => locator.evaluate(el => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'))

async function setup() {
  const db = new URL(process.env.DATABASE_URL)
  if (process.env.LOCAL_TEST_MODE !== 'true' || !['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) || !/^\/mygroomer_e2e(?:_[1-9]\d?)?$/.test(db.pathname)) {
    throw new Error('Recusando banco fora do ambiente local')
  }
  guarded = true
  for (const [id, email, name, source] of [
    [tutorId, tutorEmail, 'Tutor da taxa', 'tutor@email.com'],
    [professionalId, providerEmail, professionalName, 'groomer@email.com'],
  ]) {
    await pool.query(`INSERT INTO users(id,name,email,password,role,email_verified_at,phone_number,address)
      SELECT $1,$2,$3,password,role,NOW(),phone_number,address FROM users WHERE email=$4`, [id, name, email, source])
  }
  // Base a ~3,7 km ao norte da do seed: o por km tem distância de verdade até o endereço do tutor.
  await pool.query(`INSERT INTO providers(id,user_id,is_verified,base_address,base_postal_code,base_latitude,base_longitude,radius_km,travel_gap_minutes,manual_fit,travel_fee_mode)
    SELECT $1,$2,true,base_address,base_postal_code,base_latitude + (3.7 / 111.195),base_longitude,10,30,false,'included' FROM providers WHERE id=$3`, [providerId, professionalId, seedProvider])
  await pool.query(`INSERT INTO provider_professional_types(provider_id,professional_type_id)
    SELECT $1,professional_type_id FROM provider_professional_types WHERE provider_id=$2`, [providerId, seedProvider])
  await pool.query(`INSERT INTO provider_services(id,provider_id,service_id,price,is_active,professional_type_id,description,price_small,price_medium,price_large,duration_small_minutes,duration_medium_minutes,duration_large_minutes)
    SELECT $1,$2,service_id,$3,true,professional_type_id,'Banho para teste da taxa de deslocamento',$3,100,120,60,90,120 FROM provider_services WHERE id='10000000-0000-4000-8000-000000000010'`, [offerId, providerId, servicePrice])
  tutorToken = (await request('/auth/login', 'POST', { email: tutorEmail, password: 'admin' }, null)).token
  providerToken = (await request('/auth/login', 'POST', { email: providerEmail, password: 'admin' }, null)).token
  const days = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(key => [key, { enabled: true, start: '08:00', end: '20:00', break_start: null, break_end: null }]))
  await request('/providers/weekly-availability', 'PUT', { days, travel_gap_minutes: 30, manual_fit: false }, providerToken)
  pet = (await request('/pets', 'POST', petBody({ name: 'Bidu da taxa' }))).data
  mkdirSync(shotDir, { recursive: true })
}

// ---------- Profissional: Local de atendimento (AC-01, AC-mascara) ----------

// O profissional clonado já tem o cadastro completo: o Local abre pelo Perfil público (Editar área → Salvar).
async function openLocation(page) {
  const account = page.getByRole('tab', { name: 'Conta', exact: true }).filter({ visible: true }).first()
  await account.waitFor({ timeout: 20000 })
  await account.click()
  await button(page, 'Perfil público').filter({ visible: true }).first().click()
  await button(page, 'Editar área').filter({ visible: true }).first().click()
  await page.getByRole('radiogroup', { name: 'Taxa de deslocamento' }).filter({ visible: true }).waitFor({ timeout: 20000 })
}

async function waitEnabled(page) {
  const continueButton = button(page, 'Salvar').filter({ visible: true })
  const started = Date.now()
  while (Date.now() - started < 25000) {
    if (!(await disabled(continueButton))) return continueButton
    await page.waitForTimeout(200)
  }
  throw new Error('Salvar permaneceu desabilitado')
}

async function professionalLocation() {
  const page = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(page, { email: providerEmail, password: 'admin' })
  await openLocation(page)
  const radio = name => page.getByRole('radio', { name, exact: true }).filter({ visible: true })
  const fields = { fixed: page.getByRole('textbox', { name: 'Valor fixo' }), perKm: page.getByRole('textbox', { name: 'Valor por km' }) }
  const continueButton = button(page, 'Salvar').filter({ visible: true })
  const fieldError = page.getByText('Informe um valor maior que zero, até R$ 100.000,00.', { exact: true })

  const counts = await Promise.all(['Sem taxa', 'Valor fixo', 'Por km', 'Sob consulta', 'Inclusa'].map(name => radio(name).count()))
  check('AC-01 opções Sem taxa, Valor fixo e Por km; sem Sob consulta e Inclusa', counts.join(',') === '1,1,1,0,0', counts.join(','))
  await waitEnabled(page)
  check('AC-01 Sem taxa não mostra campo de valor', await fields.fixed.count() === 0 && await fields.perKm.count() === 0)

  await radio('Valor fixo').click()
  await fields.fixed.waitFor()
  check('AC-01 Valor fixo mostra o campo Valor fixo e desabilita Salvar sem valor', await fields.fixed.isVisible() && await fields.perKm.count() === 0 && await disabled(continueButton))
  await fields.fixed.pressSequentially('1550')
  check('AC-mascara Valor fixo mascara 1550 como R$ 15,50', norm(await fields.fixed.inputValue()) === 'R$ 15,50', await fields.fixed.inputValue())
  await waitEnabled(page)
  await fields.fixed.fill('')
  await fields.fixed.pressSequentially('0')
  check('AC-mascara Valor fixo: zero não entra no campo e Salvar fica desabilitado', norm(await fields.fixed.inputValue()) === '' && await disabled(continueButton), await fields.fixed.inputValue())
  await fields.fixed.pressSequentially('10000001')
  await fieldError.waitFor()
  check('AC-mascara Valor fixo acima de R$ 100.000,00 mostra erro no campo e mantém Salvar desabilitado', await fieldError.isVisible() && await disabled(continueButton), await fields.fixed.inputValue())
  await page.mouse.wheel(0, 3000)
  await page.waitForTimeout(300)
  const errorBox = await fieldError.boundingBox()
  const footerBox = await continueButton.boundingBox()
  check('AC-ui erro do valor fica visível acima do rodapé fixo', errorBox.y + errorBox.height <= footerBox.y, JSON.stringify({ errorBox, footerBox }))
  await shot(page, 'local-valor-fixo-erro-390')

  await radio('Por km').click()
  await fields.perKm.waitFor()
  check('AC-01 trocar para Por km limpa o valor e esconde o Valor fixo', await fields.fixed.count() === 0 && norm(await fields.perKm.inputValue()) === '' && await disabled(continueButton))
  await fields.perKm.pressSequentially('0')
  check('AC-mascara Valor por km: zero não entra no campo e Salvar fica desabilitado', norm(await fields.perKm.inputValue()) === '' && await disabled(continueButton))
  await fields.perKm.pressSequentially('10000001')
  await fieldError.waitFor()
  check('AC-mascara Valor por km acima de R$ 100.000,00 mostra erro no campo e mantém Salvar desabilitado', await fieldError.isVisible() && await disabled(continueButton))
  await fields.perKm.fill('')
  await fields.perKm.pressSequentially('200')
  check('AC-mascara Valor por km mascara 200 como R$ 2,00', norm(await fields.perKm.inputValue()) === 'R$ 2,00', await fields.perKm.inputValue())
  await waitEnabled(page)
  await shot(page, 'local-por-km-390', fields.perKm)

  await radio('Sem taxa').click()
  check('AC-01 voltar a Sem taxa esconde o campo de valor', await fields.perKm.count() === 0 && await fields.fixed.count() === 0)
  await shot(page, 'local-sem-taxa-390', radio('Sem taxa'))

  await page.setViewportSize({ width: 320, height: 844 })
  const boxes = await Promise.all(['Sem taxa', 'Valor fixo', 'Por km'].map(name => radio(name).boundingBox()))
  check('AC-ui Local em 320 px: três opções inteiras na tela, sem rolagem horizontal',
    await noHorizontalScroll(page) && boxes.every(box => box && box.x >= 0 && box.x + box.width <= 320), JSON.stringify(boxes.map(box => box && Math.round(box.x + box.width))))
  await radio('Valor fixo').click()
  await fields.fixed.pressSequentially('1500')
  await shot(page, 'local-valor-fixo-320', fields.fixed)
  await page.setViewportSize({ width: 390, height: 844 })

  // Salvar Valor fixo e reabrir: a modalidade e o valor voltam.
  const putWait = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/providers/service-location'))
  await (await waitEnabled(page)).click()
  const put = await putWait
  const sent = put.request().postDataJSON()
  check('AC-01 o PUT manda só o valor da modalidade escolhida', sent.travel_fee_mode === 'fixed' && sent.travel_fee_fixed === 15 && sent.travel_fee_per_km === null && put.status() === 200, JSON.stringify(sent))
  await button(page, 'Editar área').filter({ visible: true }).first().waitFor({ timeout: 25000 })
  await page.reload()
  await openLocation(page)
  await page.locator('[role="radio"][aria-checked="true"]', { hasText: 'Valor fixo' }).filter({ visible: true }).waitFor({ timeout: 15000 })
  check('AC-01 reabrir mostra Valor fixo com R$ 15,00', norm(await fields.fixed.inputValue()) === 'R$ 15,00', await fields.fixed.inputValue())
  await shot(page, 'local-valor-fixo-salvo-390', fields.fixed)
  await page.context().close()
}

// ---------- Tutor: perfil público e resumo (AC-02, AC-03, AC-04, AC-07, AC-ui) ----------

async function openProfile(page) {
  await page.getByRole('button', { name: 'Buscar um serviço' }).click()
  address = await fillServiceAddress(page, address)
  await page.getByRole('button', { name: new RegExp(professionalName) }).click()
  await page.getByRole('radio', { name: /^Banho, A partir de/ }).waitFor({ timeout: 20000 })
}

async function openSummary(page, iso, whileLoading) {
  await page.getByRole('radio', { name: /^Banho, A partir de/ }).click()
  await button(page, 'Agendar serviço').click()
  await page.getByText('Escolha um horário', { exact: true }).waitFor()
  await page.getByRole('radio', { name: dayLabel(openDate), exact: true }).click()
  const petOption = page.getByRole('radio', { name: new RegExp(`^${pet.name}`) })
  if (await petOption.count()) await petOption.click()
  await button(page, clock(iso)).click()
  const slotsWait = page.waitForResponse(response => response.url().includes('/bookings/slots') && response.request().method() === 'GET')
  await button(page, 'Revisar solicitação').click()
  if (whileLoading) await whileLoading()
  const slots = (await (await slotsWait).json()).data
  await page.getByTestId('booking-summary-payment').filter({ visible: true }).waitFor({ timeout: 20000 })
  return slots
}

async function tutorPage() {
  const page = await openPage(browser, { viewport: 'mobile' })
  await loginTutor(page, { email: tutorEmail, password: 'admin' })
  return page
}

async function profileLabels() {
  for (const [mode, fixed, perKm, expected, shotName] of [
    ['included', null, null, 'Sem taxa de deslocamento', 'perfil-sem-taxa-390'],
    ['fixed', 15, null, 'Deslocamento: R$ 15,00', 'perfil-valor-fixo-390'],
    ['per_km', null, 2, 'Deslocamento: R$ 2,00 por km, ida e volta', 'perfil-por-km-390'],
  ]) {
    await setFee(mode, fixed, perKm)
    const page = await tutorPage()
    await openProfile(page)
    const line = page.getByTestId('public-profile-travel-fee').filter({ visible: true })
    await line.waitFor({ timeout: 15000 })
    const text = norm(await line.innerText())
    check(`AC-02 perfil público em ${mode}: "${expected}"`, norm(text) === norm(expected) && norm(await ariaOf(line)) === norm(expected), text)
    await shot(page, shotName, line)
    const look = await line.evaluate(el => {
      const s = getComputedStyle(el)
      return { family: s.fontFamily, size: parseFloat(s.fontSize), color: s.color }
    })
    const bodySize = await page.getByText(/Raio de até/).first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    const italicLoaded = await page.evaluate(f => document.fonts.check(`14px "${f}"`) && [...document.fonts].some(x => x.family.replace(/"/g, '') === f && x.status === 'loaded'), font.italic)
    check(`AC-ui linha da taxa na Nunito Sans Italic carregada, menor que o texto do cartão e em text.secondary (${mode})`,
      look.family.includes(font.italic) && italicLoaded && look.size < bodySize && look.color === color.text.secondary, JSON.stringify({ ...look, bodySize, italicLoaded }))
    if (mode === 'per_km') {
      for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: width === 320 ? 844 : 900 })
        check(`AC-ui perfil com a taxa em ${width} px sem rolagem horizontal`, await noHorizontalScroll(page) && await line.isVisible())
        await shot(page, `perfil-por-km-${width}`, line)
      }
    }
    await page.context().close()
  }
}

async function summaryIncludedAndFixed() {
  await setFee('included')
  let page = await tutorPage()
  await openProfile(page)
  const iso = await freeSlot()
  // AC-ui: o resumo atrasa a resposta dos horários na primeira abertura para mostrar o carregando.
  await gateRoute(page, '**/api/v1/bookings/slots**', { delayMs: 2500 })
  let slots = await openSummary(page, iso, async () => {
    await page.getByText('Carregando resumo', { exact: true }).filter({ visible: true }).waitFor({ timeout: 10000 })
    check('AC-ui resumo carregando mostra "Carregando resumo"', true)
    await shot(page, 'resumo-carregando-390')
  })
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  check('AC-03 Sem taxa: a API devolve deslocamento 0 e total igual ao serviço', slots.travel_fee?.mode === 'included' && slots.total_price === slots.price, JSON.stringify(slots.travel_fee))
  check('AC-03 Sem taxa: linhas Serviço, Deslocamento "Sem taxa" e Total igual ao serviço',
    await ariaOf(page.getByTestId('booking-summary-service').filter({ visible: true })) === norm(`Serviço: ${money(servicePrice)}`)
    && await ariaOf(page.getByTestId('booking-summary-travel').filter({ visible: true })) === 'Deslocamento: Sem taxa'
    && await ariaOf(page.getByTestId('booking-summary-total').filter({ visible: true })) === norm(`Total estimado: ${money(servicePrice)}`))
  await shot(page, 'resumo-sem-taxa-390', page.getByTestId('booking-summary-payment').filter({ visible: true }))

  // AC-07: textos de cobrança.
  const payment = page.getByTestId('booking-summary-payment').filter({ visible: true })
  const paymentText = norm(await payment.innerText())
  check('AC-07 resumo diz que nada é cobrado e que o pagamento é feito ao profissional, com "Total estimado" e sem "Preço final"',
    paymentText.includes('Nenhuma cobrança') && paymentText.includes('pagamento é feito ao profissional') && paymentText.includes('Total estimado')
    && await page.getByText('Preço final').count() === 0, paymentText)

  // AC-ui: erro do resumo e nova tentativa.
  await gateRoute(page, '**/api/v1/bookings/slots**', { fail: true })
  await page.getByRole('button', { name: /Voltar/ }).filter({ visible: true }).first().click()
  await button(page, 'Revisar solicitação').waitFor()
  await button(page, 'Revisar solicitação').click()
  const retry = button(page, 'Tentar novamente').filter({ visible: true })
  await retry.waitFor({ timeout: 15000 })
  check('AC-ui erro do resumo mostra "Tentar novamente" sem o cartão de valor', await page.getByTestId('booking-summary-payment').filter({ visible: true }).count() === 0)
  await shot(page, 'resumo-erro-390')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await retry.click()
  await page.getByTestId('booking-summary-payment').filter({ visible: true }).waitFor({ timeout: 20000 })
  check('AC-ui "Tentar novamente" recarrega o resumo', true)
  await page.context().close()

  await setFee('fixed', 15)
  page = await tutorPage()
  await openProfile(page)
  slots = await openSummary(page, iso)
  check('AC-03 Valor fixo: a API devolve R$ 15,00 e total = serviço + 15', slots.travel_fee?.amount === 15 && slots.total_price === slots.price + 15, JSON.stringify(slots.travel_fee))
  check('AC-03 Valor fixo: Deslocamento R$ 15,00 e Total = serviço + R$ 15,00',
    await ariaOf(page.getByTestId('booking-summary-travel').filter({ visible: true })) === norm(`Deslocamento: ${money(15)}`)
    && await ariaOf(page.getByTestId('booking-summary-total').filter({ visible: true })) === norm(`Total estimado: ${money(servicePrice + 15)}`))
  await shot(page, 'resumo-valor-fixo-390', page.getByTestId('booking-summary-payment').filter({ visible: true }))
  await page.context().close()
  usedSlots.delete(iso)
}

async function summaryWithoutCoordinates() {
  await setFee('per_km', null, 2)
  const page = await tutorPage()
  // A resposta é real: só tira as coordenadas da consulta de horários (os endereços salvos sempre as têm).
  await page.route('**/api/v1/bookings/slots**', route => {
    const url = new URL(route.request().url())
    url.searchParams.delete('customer_latitude')
    url.searchParams.delete('customer_longitude')
    return route.continue({ url: url.toString() })
  })
  await openProfile(page)
  const iso = await freeSlot()
  const slots = await openSummary(page, iso)
  check('AC-04 sem coordenadas, a API não inventa valor', slots.travel_fee?.mode === 'per_km' && slots.travel_fee.amount === null && slots.total_price === null, JSON.stringify(slots.travel_fee))
  const travel = await ariaOf(page.getByTestId('booking-summary-travel').filter({ visible: true }))
  check('AC-04 Deslocamento mostra a tarifa por km e o aviso de distância', travel === 'Deslocamento: R$ 2,00 por km, Não foi possível calcular a distância', travel)
  check('AC-04 Total "A combinar com o profissional"', await ariaOf(page.getByTestId('booking-summary-total').filter({ visible: true })) === 'Total estimado: A combinar com o profissional')
  check('AC-04 "Solicitar agendamento" segue ativo', await button(page, 'Solicitar agendamento').isEnabled())
  const warning = page.getByText('Não foi possível calcular a distância', { exact: true }).filter({ visible: true })
  const warnColor = await warning.evaluate(el => getComputedStyle(el).color)
  check('AC-04 o aviso é informativo (texto secundário), não erro', warnColor === color.text.secondary && warnColor !== color.feedback.error, warnColor)
  await shot(page, 'resumo-por-km-sem-distancia-390', page.getByTestId('booking-summary-payment').filter({ visible: true }))
  await page.context().close()
  usedSlots.delete(iso)
}

// ---------- Por km: pedido, confirmação e detalhes (AC-03, AC-05, AC-06, AC-07, AC-ui) ----------

async function perKmBooking() {
  await setFee('per_km', null, 2)
  const page = await tutorPage()
  await openProfile(page)
  const iso = await freeSlot()
  const slots = await openSummary(page, iso)
  const quote = slots.travel_fee
  check('AC-03 Por km: a API devolve ida e volta em 0,1 km e o valor em centavos',
    quote?.mode === 'per_km' && quote.per_km === 2 && quote.round_trip_km > 0
    && quote.amount === Math.round(Math.round(quote.round_trip_km * 10) * 200 / 10) / 100
    && slots.total_price === Math.round((slots.price + quote.amount) * 100) / 100, JSON.stringify(quote))
  const travelLabel = norm(`Deslocamento: ${money(quote.amount)}, ${km(quote.round_trip_km)} ida e volta · ${money(2)}/km`)
  check('AC-03 Por km: Deslocamento com o valor e a distância de ida e volta iguais à API',
    await ariaOf(page.getByTestId('booking-summary-travel').filter({ visible: true })) === travelLabel, travelLabel)
  check('AC-03 Por km: Total = serviço + deslocamento',
    await ariaOf(page.getByTestId('booking-summary-total').filter({ visible: true })) === norm(`Total estimado: ${money(slots.total_price)}`))
  await page.getByTestId('booking-summary-payment').filter({ visible: true }).scrollIntoViewIfNeeded()
  await shot(page, 'resumo-por-km-390', page.getByTestId('booking-summary-payment').filter({ visible: true }))

  const total = page.getByTestId('booking-summary-total').filter({ visible: true })
  const detail = page.getByText(`${km(quote.round_trip_km)} ida e volta · ${money(2)}/km`, { exact: true }).filter({ visible: true })
  for (const [width, height] of [[320, 844], [1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await total.scrollIntoViewIfNeeded()
    const card = await page.getByTestId('booking-summary-payment').filter({ visible: true }).boundingBox()
    const valueBox = await total.locator('div').last().boundingBox()
    check(`AC-ui resumo em ${width} px: sem rolagem horizontal e total dentro do cartão`,
      await noHorizontalScroll(page) && valueBox.x >= card.x && valueBox.x + valueBox.width <= card.x + card.width + 0.5,
      JSON.stringify({ card, valueBox }))
    if (width !== 390) await shot(page, `resumo-por-km-${width}`, page.getByTestId('booking-summary-payment').filter({ visible: true }))
  }
  const totalInk = await total.locator('div').last().evaluate(el => getComputedStyle(el).color)
  check('AC-ui total na cor support do tema', totalInk === color.support.default, totalInk)
  const detailInk = await detail.evaluate(el => getComputedStyle(el).color)
  check('AC-ui linha auxiliar em text.secondary', detailInk === color.text.secondary, detailInk)

  const responseWait = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/bookings'))
  await button(page, 'Solicitar agendamento').click()
  const response = await responseWait
  const posted = response.request().postDataJSON()
  check('AC-05 o app não manda valor de taxa no pedido', !('travel_fee_amount' in posted) && !('total_price' in posted) && !('travel_fee_mode' in posted), JSON.stringify(posted))
  const created = (await response.json()).data.booking
  check('AC-05 a API grava a taxa igual à do resumo',
    created.travel_fee_mode === 'per_km' && created.travel_fee_amount === quote.amount && created.travel_round_trip_km === quote.round_trip_km
    && created.total_price === slots.total_price, JSON.stringify({ created: created.travel_fee_amount, quote: quote.amount }))

  await page.getByLabel('Status: Aguardando confirmação', { exact: true }).waitFor()
  const sentTotal = norm(`Total estimado: ${money(created.total_price)}`)
  check('AC-06 confirmação mostra serviço, deslocamento e total gravados',
    await ariaOf(page.getByTestId('booking-sent-price-service')) === norm(`Serviço: ${money(created.price)}`)
    && await ariaOf(page.getByTestId('booking-sent-price-travel')) === norm(`Deslocamento: ${money(created.travel_fee_amount)}, ${km(created.travel_round_trip_km)} ida e volta · ${money(2)}/km`)
    && await ariaOf(page.getByTestId('booking-sent-price-total')) === sentTotal)
  const sentText = norm(await page.getByTestId('booking-sent').innerText())
  check('AC-07 confirmação: nenhuma cobrança, pagamento ao profissional, sem "Preço final"',
    sentText.includes('Nenhuma cobrança') && sentText.includes('pagamento é feito ao profissional') && !sentText.includes('Preço final'), sentText)
  await shot(page, 'confirmacao-por-km-390', page.getByTestId('booking-sent-price'))

  // AC-05: mudar a taxa do perfil depois não altera o pedido.
  await setFee('fixed', 99)
  const reread = (await request(`/bookings/${created.id}`)).data
  check('AC-05 mudar a taxa do perfil não altera o pedido gravado', reread.travel_fee_mode === 'per_km' && reread.travel_fee_amount === quote.amount && reread.total_price === created.total_price, JSON.stringify(reread))

  // Meus agendamentos e detalhe do tutor.
  await button(page, 'Ver meus agendamentos').click()
  const cardTotal = label(page, `Total estimado: ${money(created.total_price)}`)
  await cardTotal.first().waitFor({ timeout: 15000 })
  check('AC-06 Meus agendamentos mostra o total gravado', await cardTotal.count() >= 1)
  await shot(page, 'meus-agendamentos-390', cardTotal.first())
  await cardTotal.first().click()
  const detailTotal = page.getByTestId('booking-detail-price-total').filter({ visible: true })
  await detailTotal.waitFor({ timeout: 15000 })
  check('AC-06 detalhe do tutor mostra serviço, deslocamento e total gravados',
    await ariaOf(page.getByTestId('booking-detail-price-service').filter({ visible: true })) === norm(`Serviço: ${money(created.price)}`)
    && await ariaOf(page.getByTestId('booking-detail-price-travel').filter({ visible: true })) === norm(`Deslocamento: ${money(created.travel_fee_amount)}, ${km(created.travel_round_trip_km)} ida e volta · ${money(2)}/km`)
    && await ariaOf(detailTotal) === sentTotal)
  check('AC-07 detalhe do tutor sem "Preço final"', await page.getByText('Preço final').count() === 0)
  await shot(page, 'detalhe-tutor-390', detailTotal)
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui detalhe do tutor em 320 px sem rolagem horizontal', await noHorizontalScroll(page))
  await page.context().close()
  return created
}

async function professionalViews(created) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(page, { email: providerEmail, password: 'admin' })
  const nav = page.getByRole('tab', { name: 'Solicitações', exact: true }).or(button(page, 'Solicitações'))
  await nav.first().click()
  const card = page.getByRole('article', { name: new RegExp(`^Solicitação de ${pet.name},`) }).first()
  await card.waitFor({ timeout: 15000 })
  const cardTotal = card.getByTestId('request-card-total')
  const expectedCard = norm(`Total estimado: ${money(created.total_price)}. Serviço ${money(created.price)} · Deslocamento ${money(created.travel_fee_amount)}`)
  check('AC-06 cartão da solicitação mostra o total e o deslocamento gravados', await ariaOf(cardTotal) === expectedCard, await ariaOf(cardTotal))
  check('AC-06 cartão mostra o serviço e o deslocamento', norm(await card.getByTestId('request-card-travel').innerText()) === norm(`Serviço ${money(created.price)} · Deslocamento ${money(created.travel_fee_amount)}`))
  await shot(page, 'groomer-cartao-390', card)
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui cartão em 320 px sem rolagem horizontal', await noHorizontalScroll(page))
  await shot(page, 'groomer-cartao-320', card)
  await page.setViewportSize({ width: 390, height: 844 })

  await card.getByRole('button', { name: new RegExp(`^Abrir ficha de ${pet.name}`) }).click()
  await button(page, 'Ver agendamento').click()
  const total = page.getByTestId('provider-booking-price-total').filter({ visible: true })
  await total.waitFor({ timeout: 15000 })
  check('AC-06 detalhe do profissional mostra serviço, deslocamento e total gravados',
    await ariaOf(page.getByTestId('provider-booking-price-service').filter({ visible: true })) === norm(`Serviço: ${money(created.price)}`)
    && await ariaOf(page.getByTestId('provider-booking-price-travel').filter({ visible: true })) === norm(`Deslocamento: ${money(created.travel_fee_amount)}, ${km(created.travel_round_trip_km)} ida e volta · ${money(2)}/km`)
    && await ariaOf(total) === norm(`Total estimado: ${money(created.total_price)}`))
  await shot(page, 'groomer-detalhe-390', total)
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui detalhe do profissional em 320 px sem rolagem horizontal', await noHorizontalScroll(page))
  await page.context().close()
}

async function execute() {
  await setup()
  browser = await launchBrowser()
  await professionalLocation()
  await profileLabels()
  await summaryIncludedAndFixed()
  await summaryWithoutCoordinates()
  const created = await perKmBooking()
  await professionalViews(created)
}

try {
  await execute()
} catch (error) {
  run.fail(error)
} finally {
  if (browser) await browser.close()
  try {
    if (guarded) {
      await pool.query('DELETE FROM payments WHERE booking_id IN (SELECT id FROM bookings WHERE provider_service_id=$1)', [offerId])
      await pool.query('DELETE FROM bookings WHERE provider_service_id=$1', [offerId])
      await pool.query('DELETE FROM pets WHERE owner_id=$1', [tutorId])
      await pool.query('DELETE FROM provider_services WHERE provider_id=$1', [providerId])
      await pool.query('DELETE FROM provider_weekdays WHERE provider_id=$1', [providerId]).catch(() => {})
      await pool.query('DELETE FROM provider_professional_types WHERE provider_id=$1', [providerId])
      await pool.query('DELETE FROM providers WHERE id=$1', [providerId])
      await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[tutorId, professionalId]])
    }
  } catch (error) {
    run.fail(error)
  }
  await pool.end()
  await run.finish()
}
