// Plano 040: produtos do tutor na solicitação (tutor) e no cartão/detalhe do groomer.
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { petBody } from './tutor-pet-fixture.mjs'
import {
  apiUrl as harnessApiUrl,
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

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/produtos-tutor.mjs',
  evidence: evidenceFile('040-produtos-tutor', 'produtos-tutor.log'),
})
const { check } = run
const base = `${harnessApiUrl}/api/v1`
const providerId = randomUUID(), tutorId = randomUUID(), professionalId = randomUUID(), offerId = randomUUID()
const suffix = randomUUID()
const tutorEmail = `products-ui-${suffix}@mygroomer.test`, providerEmail = `products-pro-${suffix}@mygroomer.test`
const professionalName = 'Profissional dos produtos do tutor'
let address = 'Avenida Paulista, São Paulo'
const slotGone = 'Este horário não está mais disponível. Escolha outro horário.'
const nextStep = 'O profissional precisa aceitar. Nenhuma cobrança foi feita: o pagamento é feito ao profissional.'
const detailsTitle = 'Detalhes do serviço'
const sendLabel = 'Solicitar agendamento'
const shotDir = path.dirname(evidenceFile('040-produtos-tutor', 'ui-review/resumo-390.png'))
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const addDays = (date, days) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10) }
const openDate = addDays(today, 2)
const dayLabel = date => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`))
const summaryDate = date => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${date}T12:00:00Z`))
const clock = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
const endOf = (iso, minutes) => new Date(new Date(iso).getTime() + minutes * 60000).toISOString()

let browser, guarded = false, tutorToken, providerToken, smallPet, otherPet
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

const available = pet => request(`/bookings/slots?provider_service_id=${offerId}&pet_id=${pet.id}&date=${openDate}`)

async function takeSlot(pet) {
  const data = (await available(pet)).data
  const iso = data.slots.find(value => !usedSlots.has(value))
  if (!iso) throw new Error('Sem horário livre para o próximo cenário')
  usedSlots.add(iso)
  return { iso, price: data.price, duration: data.duration_minutes }
}

async function capture(page, name, locator) {
  if (locator) await locator.scrollIntoViewIfNeeded()
  await saveScreenshot(page, path.join(shotDir, `${name}.png`))
}

async function openTimeScreen(page) {
  await page.getByRole('button', { name: 'Buscar um serviço' }).click()
  address = await fillServiceAddress(page, address)
  await page.getByRole('button', { name: new RegExp(professionalName) }).click()
  await page.getByRole('radio', { name: /^Banho, A partir de/ }).click()
  await page.getByRole('button', { name: 'Agendar serviço', exact: true }).click()
  await page.getByText('Escolha um horário', { exact: true }).waitFor()
}

async function pickSlot(page, pet, iso) {
  await page.getByRole('radio', { name: dayLabel(openDate), exact: true }).click()
  const petOption = page.getByRole('radio', { name: new RegExp(`^${pet.name}`) })
  if (await petOption.count()) await petOption.click()
  await page.getByRole('button', { name: clock(iso), exact: true }).click()
  await page.getByRole('button', { name: 'Revisar solicitação', exact: true }).waitFor()
}

async function review(page) {
  await page.getByRole('button', { name: 'Revisar solicitação', exact: true }).click()
}

function summaryLabels(pet, iso, price) {
  return [
    `Profissional: ${professionalName}`,
    `Pet: ${pet.name}`,
    'Serviço: Banho',
    `Data: ${summaryDate(openDate)}`,
    `Horário: ${clock(iso)}`,
    `Local: ${address}`,
    `Valor estimado: ${money(price)}`,
  ]
}

async function countLabels(page, labels) {
  const counts = await page.evaluate(needles => {
    const normalize = value => (value ?? '').replace(/\s+/g, ' ').trim()
    const wanted = needles.map(normalize)
    return wanted.map(needle => Array.from(document.querySelectorAll('[aria-label]'))
      .filter(element => normalize(element.getAttribute('aria-label')) === needle && element.checkVisibility())
      .length)
  }, labels)
  if (!counts.every(value => value === 1)) {
    const all = await page.evaluate(() => Array.from(document.querySelectorAll('[aria-label]')).map(element => element.getAttribute('aria-label')))
    console.log('aria-labels no DOM:', JSON.stringify(all))
  }
  return counts
}

async function waitForSummary(page) {
  await page.waitForFunction(() => Array.from(document.querySelectorAll('[aria-label]'))
    .some(element => element.getAttribute('aria-label')?.startsWith('Data: ')))
}

async function contrastOf(locator) {
  return locator.evaluate(element => {
    const parse = value => (value.match(/\d+/g) ?? []).slice(0, 3).map(Number)
    const lum = rgb => rgb.map(channel => {
      const value = channel / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
    const ink = parse(getComputedStyle(element).color)
    const back = parse(getComputedStyle(element.parentElement).backgroundColor)
    if (ink.length < 3 || back.length < 3) return 0
    const first = lum(ink), second = lum(back)
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
  })
}

async function setup() {
  const db = new URL(process.env.DATABASE_URL)
  if (process.env.LOCAL_TEST_MODE !== 'true' || !['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) || !/^\/mygroomer_e2e(?:_[1-9]\d?)?$/.test(db.pathname)) {
    throw new Error('Recusando banco fora do ambiente local')
  }
  guarded = true
  for (const [id, email, name, source] of [
    [tutorId, tutorEmail, 'Tutor dos produtos', 'tutor@email.com'],
    [professionalId, providerEmail, professionalName, 'groomer@email.com'],
  ]) {
    await pool.query(`INSERT INTO users(id,name,email,password,role,email_verified_at,phone_number,address)
      SELECT $1,$2,$3,password,role,NOW(),phone_number,address FROM users WHERE email=$4`, [id, name, email, source])
  }
  await pool.query(`INSERT INTO providers(id,user_id,is_verified,base_address,base_latitude,base_longitude,radius_km,travel_gap_minutes,manual_fit)
    SELECT $1,$2,true,base_address,base_latitude,base_longitude,radius_km,30,false FROM providers WHERE id='10000000-0000-4000-8000-000000000003'`, [providerId, professionalId])
  await pool.query(`INSERT INTO provider_professional_types(provider_id,professional_type_id)
    SELECT $1,professional_type_id FROM provider_professional_types WHERE provider_id='10000000-0000-4000-8000-000000000003'`, [providerId])
  await pool.query(`INSERT INTO provider_services(id,provider_id,service_id,price,is_active,professional_type_id,description,price_small,price_medium,price_large,duration_small_minutes,duration_medium_minutes,duration_large_minutes)
    SELECT $1,$2,service_id,80,true,professional_type_id,'Banho para teste de produtos do tutor',80,100,120,60,90,120 FROM provider_services WHERE id='10000000-0000-4000-8000-000000000010'`, [offerId, providerId])
  tutorToken = (await request('/auth/login', 'POST', { email: tutorEmail, password: 'admin' }, null)).token
  providerToken = (await request('/auth/login', 'POST', { email: providerEmail, password: 'admin' }, null)).token
  const days = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(key => [key, { enabled: true, start: '09:00', end: '18:00', break_start: '12:00', break_end: '13:00' }]))
  await request('/providers/weekly-availability', 'PUT', { days, travel_gap_minutes: 30, manual_fit: false }, providerToken)
  smallPet = (await request('/pets', 'POST', petBody({ name: 'Luna produtos' }))).data
  otherPet = (await request('/pets', 'POST', petBody({ name: 'Thor sem produtos' }))).data
  mkdirSync(shotDir, { recursive: true })
}


const productsText = 'Shampoo hipoalergênico e condicionador'
const requiredMessage = 'Informe quais produtos você vai fornecer'
const option = page => page.getByRole('checkbox', { name: 'Prefiro que usem meus produtos', exact: true })
const productsField = page => page.getByLabel(/^Quais produtos você vai fornecer/)
const sendButton = page => page.getByRole('button', { name: sendLabel, exact: true })
const isPost = request => request.method() === 'POST' && request.url().endsWith('/bookings')
const storedProducts = async id => (await pool.query('SELECT tutor_products, booking_status FROM bookings WHERE id=$1', [id])).rows[0]

async function openSummary(page, pet, slot) {
  await loginTutor(page, { email: tutorEmail, password: 'admin' })
  await openTimeScreen(page)
  await pickSlot(page, pet, slot.iso)
  await review(page)
  await waitForSummary(page)
  await option(page).waitFor()
}

async function tutorWithProducts(page, slot) {
  await openSummary(page, smallPet, slot)
  check('AC-01 opção de produtos do tutor começa desligada', await option(page).getAttribute('aria-checked') === 'false')
  check('AC-01 campo de produtos fica escondido com a opção desligada', await productsField(page).count() === 0)
  await capture(page, 'resumo-opcao-desligada-390', page.getByTestId('tutor-products'))

  const posts = []
  page.on('request', request => { if (isPost(request)) posts.push(request) })
  await option(page).click()
  await productsField(page).waitFor()
  check('AC-02 opção ligada mostra o campo de texto', await option(page).getAttribute('aria-checked') === 'true' && await productsField(page).isVisible())
  check('AC-02 envio continua disponível para mostrar o erro do campo vazio', await sendButton(page).isEnabled())
  await productsField(page).fill('   ')
  await sendButton(page).click()
  await page.getByText(requiredMessage, { exact: true }).waitFor()
  await page.waitForTimeout(400)
  const empty = await pool.query('SELECT count(*)::int AS total FROM bookings WHERE provider_service_id=$1', [offerId])
  check('AC-02 texto vazio impede enviar: mostra o erro e não chama a API', posts.length === 0 && empty.rows[0].total === 0, `posts=${posts.length} rows=${empty.rows[0].total}`)
  check('AC-02 o resumo continua na tela após o erro', await page.getByLabel('Status: Aguardando confirmação', { exact: true }).count() === 0 && await sendButton(page).isVisible())
  await capture(page, 'resumo-erro-vazio-390', page.getByTestId('tutor-products'))

  await productsField(page).fill(productsText)
  check('AC-02 erro some ao preencher', await page.getByText(requiredMessage, { exact: true }).count() === 0)
  await capture(page, 'resumo-opcao-ligada-390', page.getByTestId('tutor-products'))

  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui opção e campo em 320 sem overflow horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await capture(page, 'resumo-opcao-ligada-320', page.getByTestId('tutor-products'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await capture(page, 'resumo-opcao-ligada-1440', page.getByTestId('tutor-products'))
  await page.setViewportSize({ width: 390, height: 844 })
  const box = await option(page).boundingBox()
  check('AC-ui opção com área de toque >=44', box.height >= 44, `${Math.round(box.width)}x${Math.round(box.height)}`)

  await gateRoute(page, '**/api/v1/bookings', { fail: false, delayMs: 1500 })
  const requestWait = page.waitForRequest(isPost)
  const responseWait = page.waitForResponse(response => isPost(response.request()))
  await sendButton(page).click()
  const posted = (await requestWait).postDataJSON()
  await page.getByLabel('Enviando solicitação', { exact: true }).waitFor()
  check('AC-ui envio em andamento desabilita envio, opção e campo',
    await sendButton(page).isDisabled() && await option(page).isDisabled() && !(await productsField(page).isEditable()))
  await capture(page, 'resumo-enviando-390', page.getByTestId('tutor-products'))
  check('AC-02 envio leva a opção ligada e o texto', posted.brings_own_products === true && posted.tutor_products === productsText, JSON.stringify(posted))
  const response = await responseWait
  const booking = (await response.json()).data.booking
  await page.getByLabel('Status: Aguardando confirmação', { exact: true }).waitFor()
  check('AC-02 confirmação mostra os produtos do tutor', await page.getByLabel(`Seus produtos: ${productsText}`, { exact: true }).count() === 1)
  await capture(page, 'confirmacao-produtos-390', page.getByLabel(`Seus produtos: ${productsText}`, { exact: true }))
  const row = await storedProducts(booking.id)
  check('AC-02 solicitação gravada com os produtos', response.status() === 201 && row.tutor_products === productsText, JSON.stringify(row))
  await page.context().close()
  return booking.id
}

async function tutorWithoutProducts(page, slot) {
  await openSummary(page, otherPet, slot)
  await option(page).click()
  await productsField(page).fill('Texto que não deve ir')
  await option(page).click()
  check('AC-04 desligar a opção esconde o campo', await productsField(page).count() === 0 && await option(page).getAttribute('aria-checked') === 'false')
  const requestWait = page.waitForRequest(isPost)
  const responseWait = page.waitForResponse(response => isPost(response.request()))
  await sendButton(page).click()
  const posted = (await requestWait).postDataJSON()
  check('AC-04 opção desligada não envia o campo', !('tutor_products' in posted) && !('brings_own_products' in posted), JSON.stringify(posted))
  const response = await responseWait
  const booking = (await response.json()).data.booking
  await page.getByLabel('Status: Aguardando confirmação', { exact: true }).waitFor()
  check('AC-04 confirmação sem a linha de produtos', await page.getByLabel(/^Seus produtos:/).count() === 0)
  const row = await storedProducts(booking.id)
  check('AC-04 solicitação gravada sem o campo', response.status() === 201 && row.tutor_products === null, JSON.stringify(row))
  await page.context().close()
  return booking.id
}

async function tutorSendError(page, slot) {
  await openSummary(page, smallPet, slot)
  await option(page).click()
  await productsField(page).fill(productsText)
  await gateRoute(page, '**/api/v1/bookings', { fail: true, delayMs: 0 })
  await sendButton(page).click()
  const alert = page.getByRole('alert')
  await alert.first().waitFor()
  check('AC-ui erro do envio aparece e mantém o resumo', await page.getByLabel('Status: Aguardando confirmação', { exact: true }).count() === 0
    && await sendButton(page).isEnabled())
  check('AC-ui erro do envio preserva a opção e o texto', await option(page).getAttribute('aria-checked') === 'true' && await productsField(page).inputValue() === productsText)
  await capture(page, 'resumo-erro-envio-390', alert.first())
  const rows = await pool.query('SELECT count(*)::int AS total FROM bookings WHERE provider_service_id=$1 AND scheduled_at=$2', [offerId, slot.iso])
  check('AC-ui erro do envio não grava solicitação', rows.rows[0].total === 0, `rows=${rows.rows[0].total}`)
  await page.context().close()
}

const openRequests = async page => {
  const nav = page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true }))
  await nav.first().click()
  await page.getByText('Solicitações recebidas', { exact: true }).waitFor({ timeout: 15000 })
}
const requestCard = (page, petName) => page.getByRole('article', { name: new RegExp(`^Solicitação de ${petName},`) })

async function openDetail(page, petName) {
  await openRequests(page)
  await requestCard(page, petName).getByRole('button', { name: new RegExp(`^Abrir ficha de ${petName}`) }).click()
  await page.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
  await page.getByText('Detalhes do agendamento', { exact: true }).waitFor({ timeout: 15000 })
}

async function groomer(page, withId, withoutId) {
  await loginProfessional(page, { email: providerEmail, password: 'admin' })
  await openRequests(page)
  const card = requestCard(page, smallPet.name)
  await card.waitFor()
  check('AC-03 cartão da solicitação mostra os produtos do tutor', await card.getByText(`Produtos do tutor: ${productsText}`, { exact: true }).isVisible())
  check('AC-04 cartão sem produtos não mostra a linha', await requestCard(page, otherPet.name).getByTestId('request-card-tutor-products').count() === 0)
  await capture(page, 'groomer-cartao-390', card)

  await openDetail(page, otherPet.name)
  check('AC-04 detalhe sem produtos não mostra a seção', await page.getByTestId('booking-detail-tutor-products').count() === 0
    && await page.getByRole('group', { name: 'Produtos do tutor' }).count() === 0)
  await page.getByRole('button', { name: 'Voltar', exact: true }).first().click()
  await page.getByRole('button', { name: 'Voltar', exact: true }).first().click().catch(() => {})

  await openDetail(page, smallPet.name)
  const section = page.getByRole('group', { name: 'Produtos do tutor' })
  await section.waitFor()
  check('AC-03 detalhe mostra os produtos do tutor', await section.getByText(productsText, { exact: true }).isVisible())
  await capture(page, 'groomer-detalhe-390', section)
  await page.setViewportSize({ width: 320, height: 844 })
  check('AC-ui detalhe em 320 sem overflow horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await capture(page, 'groomer-detalhe-320', section)
  await page.setViewportSize({ width: 390, height: 844 })

  const patchWait = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith(`/bookings/${withId}/status`))
  await page.getByRole('button', { name: 'Recusar agendamento', exact: true }).click()
  const patch = await patchWait
  const row = await storedProducts(withId)
  check('AC-03 groomer recusa o atendimento pelo fluxo existente', patch.status() === 200 && row.booking_status === 'cancelled', `status=${patch.status()} row=${JSON.stringify(row)}`)
  const without = await storedProducts(withoutId)
  check('AC-04 a outra solicitação segue pendente', without.booking_status === 'pending_confirmation', JSON.stringify(without))
  await page.context().close()
}

async function execute() {
  await setup()
  browser = await launchBrowser()
  const withId = await tutorWithProducts(await openPage(browser), await takeSlot(smallPet))
  const withoutId = await tutorWithoutProducts(await openPage(browser), await takeSlot(otherPet))
  await tutorSendError(await openPage(browser), await takeSlot(smallPet))
  await groomer(await openPage(browser), withId, withoutId)
}

try {
  await execute()
} catch (error) {
  run.fail(error)
} finally {
  if (browser) await browser.close()
  try {
    if (guarded) {
      await pool.query('DELETE FROM bookings WHERE provider_service_id=$1', [offerId])
      await pool.query('DELETE FROM pets WHERE owner_id=$1', [tutorId])
      await pool.query('DELETE FROM provider_services WHERE provider_id=$1', [providerId])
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
