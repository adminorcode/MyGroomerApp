// Plano 074 — espécies por serviço: cardápio, busca, perfil, pet, agendamento e reagendamento de gato.
// Uso: E2E_SLOT=<n> node --import ./e2e/preload.mjs e2e/cat-species.mjs
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { apiUrl, applySearchFilters, evidenceFile, gateRoute, launchBrowser, loginProfessional, loginTutor, openAccount, openPage, openSearchFilters, saveScreenshot, startRun } from './harness.mjs'
import { attachPetPhoto, fillPetWeight } from './pet-form.mjs'
import { color, control } from './tokens.mjs'
import { petBody } from './tutor-pet-fixture.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '074-cat-species'
const run = startRun({ command: 'node --import ./e2e/preload.mjs e2e/cat-species.mjs', evidence: evidenceFile(plan, 'cat-species.log') })
const { check } = run

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const seed = {
  provider: '10000000-0000-4000-8000-000000000003',
  banho: '10000000-0000-4000-8000-000000000010',
  both: '10000000-0000-4000-8000-000000000012',
}
const NEED_SPECIES = 'Escolha ao menos uma espécie atendida.'
const NO_CATS = 'Este serviço não atende gatos.'
const OTHER = 'Por enquanto, os agendamentos são só para cães e gatos.'
const GROOMER = 'Groomer de Teste'
const DOG_ONLY = 'Só Cães 074'
const HOME = { label: 'home', address: 'Avenida Paulista, 1000, São Paulo', latitude: -23.5614, longitude: -46.6559, is_default: true }
const suffix = randomUUID().slice(0, 8)
const accounts = Object.fromEntries(['cats', 'mixed', 'none', 'form'].map(key => [key, { email: `074-${key}-${suffix}@mygroomer.test`, password: 'admin' }]))
const pets = {}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const addDays = (date, days) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10) }
const openDate = addDays(today, 2)
const dayLabel = date => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`))

// Telas empilhadas continuam no DOM: vale só o que está visível e fora de aria-hidden.
const live = locator => locator.and(locator.page().locator(':not([aria-hidden="true"]):not([aria-hidden="true"] *)')).filter({ visible: true })
const button = (page, name) => live(page.getByRole('button', { name, exact: typeof name === 'string' }))
const field = (page, name) => live(page.getByRole('textbox', { name, exact: true }))
const textOf = (page, text) => live(page.getByText(text, { exact: true }))
const money = value => value.replace(/\u00a0/g, ' ')
const visibleText = async page => money(await page.evaluate(() => [...document.querySelectorAll('div,span,p')]
  .filter(node => node.childElementCount === 0 && !node.closest('[aria-hidden="true"]') && node.getBoundingClientRect().width > 0)
  .map(node => node.textContent).join('\n')))
const noNull = async (page, name) => {
  const text = await visibleText(page)
  check(name, !/\b(null|undefined|NaN)\b/.test(text), text.match(/.*\b(null|undefined|NaN)\b.*/)?.[0])
}
const noOverflow = async (page, name) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(name, extra <= 0, `${extra} px`)
}
const shot = async (page, name) => {
  await page.waitForTimeout(500)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/cat-species-${name}.png`))
}

async function request(route, token, method = 'GET', body) {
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
const login = async account => (await request('/auth/login', null, 'POST', account)).token

async function setup() {
  for (const [key, account] of Object.entries(accounts)) {
    await pool.query(`INSERT INTO users(id,name,email,password,role,email_verified_at,phone_number,address)
      SELECT $1,$2,$3,password,role,NOW(),phone_number,address FROM users WHERE email='tutor@email.com'`, [randomUUID(), `Tutor 074 ${key}`, account.email])
    account.token = await login(account)
    await request('/customer-addresses', account.token, 'POST', HOME)
  }
  const create = async (key, name, body) => (await request('/pets', accounts[key].token, 'POST', petBody({ name, ...body }))).data
  pets.mia = await create('cats', 'Mia', { species: 'cat', size: null, weight_kg: 4 })
  pets.bob = await create('mixed', 'Bob', { size: 'medium' })
  pets.luna = await create('mixed', 'Luna', { species: 'cat', size: null, weight_kg: 4 })
  pets.pipoca = await create('mixed', 'Pipoca', { species: 'other', size: 'small', weight_kg: 1 })

  // Segundo profissional no mesmo lugar, com um serviço que ficou no padrão da migração (só cão).
  const userId = randomUUID(), providerId = randomUUID()
  const email = `074-pro-${suffix}@mygroomer.test`
  await pool.query(`INSERT INTO users(id,name,email,password,role,email_verified_at,phone_number,address)
    SELECT $1,$2,$3,password,role,NOW(),phone_number,address FROM users WHERE email='groomer@email.com'`, [userId, DOG_ONLY, email])
  await pool.query(`INSERT INTO providers(id,user_id,is_verified,base_address,base_latitude,base_longitude,radius_km,travel_gap_minutes,manual_fit)
    SELECT $1,$2,true,base_address,base_latitude,base_longitude,radius_km,30,false FROM providers WHERE id=$3`, [providerId, userId, seed.provider])
  await pool.query(`INSERT INTO provider_professional_types(provider_id,professional_type_id)
    SELECT $1,professional_type_id FROM provider_professional_types WHERE provider_id=$2`, [providerId, seed.provider])
  await pool.query(`INSERT INTO provider_services(id,provider_id,service_id,price,is_active,professional_type_id,description,price_small,price_medium,price_large,duration_small_minutes,duration_medium_minutes,duration_large_minutes)
    SELECT $1,$2,service_id,70,true,professional_type_id,'Banho só para cães',70,75,85,60,90,120 FROM provider_services WHERE id=$3`, [randomUUID(), providerId, seed.banho])

  const days = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(key => [key, { enabled: true, start: '09:00', end: '18:00', break_start: '12:00', break_end: '13:00' }]))
  accounts.groomer = { email: 'groomer@email.com', password: 'admin' }
  accounts.groomer.token = await login(accounts.groomer)
  for (const token of [accounts.groomer.token, await login({ email, password: 'admin' })]) {
    await request('/providers/weekly-availability', token, 'PUT', { days, travel_gap_minutes: 30, manual_fit: false })
  }
}

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços' }).or(page.getByRole('button', { name: 'Serviços', exact: true })).first()
  await tab.waitFor({ timeout: 20000 })
  await tab.click()
  await button(page, 'Editar Banho').waitFor({ timeout: 20000 })
}
const cardOf = (page, name) => button(page, `Editar ${name}`).locator(`xpath=ancestor::div[.//*[normalize-space(.)="${name}"]][1]`)
const cells = async (page, name) => (await cardOf(page, name).getByLabel(/^(Pequeno|Médio|Grande|Gato): /).evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).map(money)
// Texto maior que a própria célula invade a vizinha, mesmo sem rolagem horizontal.
const clippedPrices = (page, name) => cardOf(page, name).getByLabel(/^(Pequeno|Médio|Grande|Gato): /).evaluateAll(nodes => nodes.flatMap(node => {
  const box = node.getBoundingClientRect()
  return [...node.querySelectorAll('*')].filter(child => {
    if (child.childElementCount) return false
    const range = document.createRange()
    range.selectNodeContents(child)
    const text = range.getBoundingClientRect()
    return text.width > 0 && (text.left < box.left || text.right > box.right)
  }).map(child => child.textContent)
}))
const speciesBox = (page, species) => live(page.getByTestId(`service-species-${species}`))
const checked = locator => locator.getAttribute('aria-checked')
const saveMenu = async page => {
  const saved = page.waitForResponse(response => response.url().includes('/providers/menu') && response.request().method() === 'PUT')
  await button(page, 'Salvar').click()
  return saved
}

// --- Profissional: aviso, editor, máscara e cartão (AC-01, AC-02, AC-06, AC-mascara) ---
async function menuFlow(browser) {
  const page = await openPage(browser)
  await loginProfessional(page)
  await openServices(page)
  const seeded = await Promise.all(['Banho', 'Tosa', 'Banho e tosa'].map(name => cells(page, name)))
  check('AC-06 serviços que já existiam aparecem só com os três portes de cão', seeded.every(list => list.length === 3 && !list.some(label => label.startsWith('Gato'))), JSON.stringify(seeded))
  const notice = live(page.getByTestId('cat-service-notice'))
  await notice.waitFor({ timeout: 10000 })
  check('AC-06 aviso de gatos no cardápio', (await notice.innerText()).includes('Você atende gatos? Marque a espécie em cada serviço para aparecer nas buscas de gato.'))
  check('AC-ui aviso com o mascote gato', await notice.getByTestId('artwork-cat-mascot').locator('img').evaluate(el => el.naturalWidth > 0))
  await shot(page, 'cardapio-aviso-390')
  await button(page, 'Agora não').click()
  await notice.waitFor({ state: 'hidden' })
  await page.reload()
  await openServices(page)
  await page.waitForTimeout(800)
  check('AC-06 aviso dispensado não volta depois de recarregar', await notice.count() === 0)

  await button(page, 'Editar Banho').click()
  await speciesBox(page, 'dog').waitFor()
  check('AC-06 editor abre com Cão marcado e Gato desmarcado', await checked(speciesBox(page, 'dog')) === 'true' && await checked(speciesBox(page, 'cat')) === 'false' && await live(page.getByTestId('cat-value')).count() === 0)
  const target = await speciesBox(page, 'cat').boundingBox()
  check('AC-ui opção de espécie com alvo de 44 px ou mais', target.height >= control.touch, JSON.stringify(target))

  await speciesBox(page, 'dog').click()
  check('AC-02 sem espécie: motivo no editor e nenhum campo de preço', await textOf(page, NEED_SPECIES).count() === 1 && await live(page.getByRole('textbox', { name: /^Preço / })).count() === 0)
  await shot(page, 'editor-sem-especie-390')
  await button(page, 'Salvar serviço').click()
  await textOf(page, NEED_SPECIES).waitFor()
  check('AC-02 sem espécie: motivo no cardápio e Salvar desabilitado', await button(page, 'Salvar').isDisabled())

  await button(page, 'Editar Banho').click()
  await speciesBox(page, 'cat').click()
  await field(page, 'Preço gato').waitFor()
  check('AC-01 só Gato: um preço e uma duração, sem portes', await live(page.getByRole('textbox', { name: /^Preço / })).count() === 1 && await live(page.getByRole('textbox', { name: /^Duração / })).count() === 1 && await live(page.getByTestId('dog-small')).count() === 0)
  await button(page, 'Salvar serviço').click()
  await textOf(page, 'Complete a descrição, o preço e a duração para gato antes de continuar.').waitFor()
  check('AC-02 gato sem preço: motivo próprio e Salvar desabilitado', await button(page, 'Salvar').isDisabled())
  await button(page, 'Editar Banho').click()

  const price = field(page, 'Preço gato'), duration = field(page, 'Duração gato')
  await price.pressSequentially('9000')
  check('AC-mascara preço de gato vira R$ 90,00 na digitação', money(await price.inputValue()) === 'R$ 90,00', await price.inputValue())
  await price.press('End'); await price.press('Backspace')
  check('AC-mascara Backspace apaga o último dígito (R$ 9,00)', money(await price.inputValue()) === 'R$ 9,00', await price.inputValue())
  const priceError = textOf(page, 'Maior que zero, até R$ 100.000,00')
  await price.fill(''); await price.pressSequentially('000')
  const zero = await price.inputValue()
  check('AC-mascara preço zero não é aceito', !zero || await priceError.count() === 1, zero)
  await price.fill(''); await price.pressSequentially('10000001')
  check('AC-mascara preço acima de R$ 100.000,00 mostra erro', await priceError.count() === 1, await price.inputValue())
  await price.fill(''); await price.pressSequentially('9000')
  const durationError = textOf(page, 'De 1 a 600 minutos')
  await duration.fill('0')
  const zeroMinutes = await durationError.count()
  await duration.fill('601')
  check('AC-mascara duração 0 e 601 mostram erro', zeroMinutes === 1 && await durationError.count() === 1)
  await shot(page, 'editor-gato-erro-390')
  await duration.fill('50')

  await speciesBox(page, 'dog').click()
  await field(page, 'Preço pequeno').waitFor()
  check('AC-01 marcar Cão de novo devolve os valores por porte', money(await field(page, 'Preço pequeno').inputValue()) === 'R$ 80,00' && await field(page, 'Duração grande').inputValue() === '90')
  check('AC-01 as duas espécies: quatro preços', await live(page.getByRole('textbox', { name: /^Preço / })).count() === 4)
  await live(page.getByTestId('service-species')).scrollIntoViewIfNeeded()
  await shot(page, 'editor-duas-especies-390')
  await field(page, 'Duração gato').scrollIntoViewIfNeeded()
  await shot(page, 'editor-valor-gato-390')
  for (const [width, height] of [[320, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await noOverflow(page, `AC-ui editor sem rolagem horizontal em ${width}`)
    await live(page.getByTestId('service-species')).scrollIntoViewIfNeeded()
    await shot(page, `editor-duas-especies-${width}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Salvar serviço').click()

  // Tosa fica só para gato; "Banho e tosa" continua só para cão.
  await button(page, 'Editar Tosa').click()
  await speciesBox(page, 'cat').click()
  await speciesBox(page, 'dog').click()
  await field(page, 'Preço gato').pressSequentially('11000')
  await field(page, 'Duração gato').fill('45')
  await button(page, 'Salvar serviço').click()

  // Resposta 422 do cardápio: a mensagem da API aparece e nada se perde.
  await page.route('**/api/v1/providers/menu', route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, message: NEED_SPECIES }) })
    : route.continue())
  await saveMenu(page)
  await textOf(page, NEED_SPECIES).first().waitFor({ timeout: 10000 })
  check('AC-02 recusa da API aparece no cardápio e mantém o rascunho', (await cells(page, 'Tosa')).join() === 'Gato: R$ 110,00, 45 min')
  await page.unroute('**/api/v1/providers/menu')

  const saved = await saveMenu(page)
  check('AC-01 Salvar grava o cardápio', saved.status() === 200, `${saved.status()}`)
  await textOf(page, 'Cardápio salvo.').waitFor({ timeout: 15000 })
  const sent = saved.request().postDataJSON().offers.map(offer => offer.species.join('+'))
  check('AC-01 cada serviço envia a sua espécie', JSON.stringify([...sent].sort()) === JSON.stringify(['cat', 'dog', 'dog+cat']), sent.join(' | '))
  await page.reload()
  await openServices(page)
  const both = await cells(page, 'Banho'), only = await cells(page, 'Tosa'), dogs = await cells(page, 'Banho e tosa')
  check('AC-01 cartão com as duas: três portes e Gato', both.length === 4 && both[3] === 'Gato: R$ 90,00, 50 min', JSON.stringify(both))
  check('AC-01 cartão só de gato mostra só Gato', only.join() === 'Gato: R$ 110,00, 45 min', JSON.stringify(only))
  check('AC-01 cartão só de cão segue com três portes', dogs.length === 3 && dogs.every(label => !label.startsWith('Gato')))
  for (const [width, height] of [[320, 844], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await noOverflow(page, `AC-ui cardápio sem rolagem horizontal em ${width}`)
    const clipped = [...await clippedPrices(page, 'Banho'), ...await clippedPrices(page, 'Banho e tosa')]
    check(`AC-ui preços do cartão cabem na célula em ${width}`, clipped.length === 0, clipped.join(' | '))
    await shot(page, `cardapio-${width}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Editar Banho').click()
  await speciesBox(page, 'cat').waitFor()
  check('AC-01 reabrir mantém espécies e valores', await checked(speciesBox(page, 'dog')) === 'true' && await checked(speciesBox(page, 'cat')) === 'true' && money(await field(page, 'Preço gato').inputValue()) === 'R$ 90,00' && await field(page, 'Duração gato').inputValue() === '50')
  await page.context().close()
}

const resultCard = (page, name) => button(page, `${name}, ver perfil`)
// O botão do cartão fica por baixo do conteúdo: o texto está no contêiner.
const cardText = (page, name) => resultCard(page, name).locator('xpath=..').innerText().then(money)
const pill = (page, species) => live(page.getByTestId(`search-species-${species}`))
const pillOn = async (page, species) => /, selecionado$/.test(await pill(page, species).getAttribute('aria-label'))
const filters = page => live(page.getByTestId('search-filters-button'))

async function openSearch(page, account) {
  const calls = []
  page.on('request', item => { if (item.url().includes('/providers/coverage') && item.method() === 'GET') calls.push(new URL(item.url()).searchParams.get('species')) })
  await loginTutor(page, account)
  await page.getByRole('button', { name: 'Buscar um serviço' }).click()
  return calls
}

// --- Busca (AC-03, AC-10, AC-ui) ---
async function searchFlow(browser) {
  const page = await openPage(browser)
  const gate = { fail: false, delayMs: 0 }
  await gateRoute(page, '**/api/v1/providers/coverage**', gate)
  const calls = await openSearch(page, accounts.cats)
  await resultCard(page, GROOMER).waitFor({ timeout: 20000 })
  await page.waitForTimeout(1200)
  check('AC-10 só gatos: Gato já selecionado', await pillOn(page, 'cat') && !await pillOn(page, 'dog') && await filters(page).getAttribute('aria-label') === 'Filtros, 1 aplicado')
  check('AC-10 só gatos: uma única chamada à busca, com a espécie', JSON.stringify(calls) === '["cat"]', JSON.stringify(calls))
  check('AC-03 Gato esconde quem só atende cão', await resultCard(page, DOG_ONLY).count() === 0)
  const catCard = await cardText(page, GROOMER)
  check('AC-03 cartão mostra o preço de gato', catCard.includes('R$ 90,00') && !catCard.includes('R$ 80,00'), catCard)
  const box = await pill(page, 'cat').boundingBox()
  check('AC-ui pílula de espécie com alvo de 44 px', box.height >= control.touch, JSON.stringify(box))
  for (const [width, height] of [[320, 844], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await noOverflow(page, `AC-ui busca sem rolagem horizontal em ${width}`)
    await shot(page, `busca-gato-${width}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })

  const sheet = await openSearchFilters(page)
  const option = name => sheet.getByRole('radiogroup', { name: 'Espécie' }).getByRole('radio', { name, exact: true })
  check('AC-03 folha mostra a mesma espécie da pílula', await option('Gato, selecionado').count() === 1)
  await sheet.getByRole('button', { name: 'Ver 1 profissional', exact: true }).waitFor({ timeout: 10000 })
  await option('Cão').click()
  await sheet.getByRole('button', { name: 'Ver 2 profissionais', exact: true }).waitFor({ timeout: 10000 })
  check('AC-03 trocar na folha reconta sem mudar a lista', await pillOn(page, 'cat') && await resultCard(page, DOG_ONLY).count() === 0)
  await shot(page, 'filtros-especie-390')
  await applySearchFilters(page)
  await resultCard(page, DOG_ONLY).waitFor({ timeout: 10000 })
  const dogCard = await cardText(page, GROOMER)
  check('AC-03 Cão mostra os dois, com preço de cão', await pillOn(page, 'dog') && dogCard.includes('R$ 80,00') && !dogCard.includes('R$ 90,00'), dogCard)
  await openSearchFilters(page)
  await sheet.getByRole('button', { name: 'Limpar', exact: true }).click()
  await applySearchFilters(page)
  await page.waitForTimeout(1200)
  check('AC-10 "Limpar" não volta a preencher', !await pillOn(page, 'cat') && !await pillOn(page, 'dog') && await filters(page).getAttribute('aria-label') === 'Filtros')

  // Vazio por espécie, com outros filtros e com saída.
  await page.unroute('**/api/v1/providers/coverage**')
  await page.route('**/api/v1/providers/coverage**', async route => {
    if (new URL(route.request().url()).searchParams.get('species') !== 'cat') return route.continue()
    const response = await route.fetch()
    const json = await response.json()
    json.data.providers = []
    return route.fulfill({ response, json })
  })
  await pill(page, 'cat').click()
  const empty = live(page.getByTestId('search-species-empty'))
  await empty.waitFor({ timeout: 10000 })
  check('AC-ui vazio diz a espécie', (await empty.innerText()).includes('Nenhum profissional atende gatos neste endereço.') && await empty.getByRole('button', { name: 'Limpar filtros' }).count() === 0)
  await shot(page, 'busca-vazio-gato-390')
  await live(page.getByRole('switch', { name: 'Disponíveis hoje', exact: true })).click()
  check('AC-ui vazio com outro filtro não culpa só a espécie', (await empty.innerText()).includes('Nenhum profissional para gatos com esta busca.') && await empty.getByRole('button', { name: 'Limpar filtros' }).count() === 1)
  await shot(page, 'busca-vazio-filtros-390')
  await live(page.getByRole('switch', { name: 'Disponíveis hoje', exact: true })).click()
  await empty.getByRole('button', { name: 'Ver todas as espécies' }).click()
  await resultCard(page, DOG_ONLY).waitFor({ timeout: 10000 })
  check('AC-ui "Ver todas as espécies" devolve a lista', !await pillOn(page, 'cat') && await resultCard(page, GROOMER).count() === 1)
  await page.unroute('**/api/v1/providers/coverage**')

  // Carregando e erro da busca com a espécie marcada.
  await gateRoute(page, '**/api/v1/providers/coverage**', gate)
  gate.delayMs = 2000
  await live(page.getByRole('textbox', { name: 'Profissional, serviço ou tipo de atendimento' })).fill('Gro')
  await textOf(page, 'Buscando profissionais').waitFor({ timeout: 5000 })
  check('AC-ui carregando com texto', true)
  gate.delayMs = 0
  await resultCard(page, GROOMER).waitFor({ timeout: 15000 })
  gate.fail = true
  await live(page.getByRole('textbox', { name: 'Profissional, serviço ou tipo de atendimento' })).fill('Groo')
  await button(page, 'Tentar novamente').waitFor({ timeout: 15000 })
  gate.fail = false
  await button(page, 'Tentar novamente').click()
  await resultCard(page, GROOMER).waitFor({ timeout: 15000 })
  check('AC-ui erro da busca tem nova tentativa', true)
  await page.context().close()

  for (const [key, name] of [['mixed', 'espécies misturadas'], ['none', 'sem pets']]) {
    const other = await openPage(browser)
    const otherCalls = await openSearch(other, accounts[key])
    await resultCard(other, DOG_ONLY).waitFor({ timeout: 20000 })
    await other.waitForTimeout(1000)
    check(`AC-10 ${name}: nenhuma espécie selecionada, uma chamada`, !await pillOn(other, 'cat') && !await pillOn(other, 'dog') && JSON.stringify(otherCalls) === '[null]', JSON.stringify(otherCalls))
    await other.context().close()
  }

  const broken = await openPage(browser)
  await gateRoute(broken, '**/api/v1/pets', { fail: true, delayMs: 0 })
  await openSearch(broken, accounts.cats)
  await resultCard(broken, DOG_ONLY).waitFor({ timeout: 20000 })
  check('AC-ui erro ao carregar pets não impede a busca', !await pillOn(broken, 'cat') && !await pillOn(broken, 'dog'))
  await broken.context().close()
}

const serviceOption = (page, name) => live(page.getByRole('radio', { name: new RegExp(`^${name}, `) }))
async function openProfile(page) {
  await resultCard(page, GROOMER).click()
  await serviceOption(page, 'Banho').waitFor({ timeout: 20000 })
}
async function checkProfile(page, where) {
  const label = async name => money(await serviceOption(page, name).getAttribute('aria-label'))
  const values = [await label('Banho'), await label('Tosa'), await label('Banho e tosa')]
  check(`AC-05 ${where}: cão e gato com preços separados`, values[0] === 'Banho, Cão a partir de R$ 80,00, Gato R$ 90,00', values[0])
  check(`AC-05 ${where}: "Só gatos" com o preço de gato`, values[1] === 'Tosa, R$ 110,00, só gatos' && await textOf(page, 'Só gatos').count() === 1, values[1])
  check(`AC-05 ${where}: "Só cães" com "a partir de"`, values[2] === 'Banho e tosa, A partir de R$ 150,00, só cães' && await textOf(page, 'Só cães').count() === 1, values[2])
}
const petRadio = (page, name) => live(page.getByRole('radio', { name: new RegExp(`^${name}\\.`) }))

// --- Perfil e escolha do pet, com espécies misturadas (AC-04, AC-05, AC-08) ---
async function profileFlow(browser) {
  const page = await openPage(browser)
  await openSearch(page, accounts.mixed)
  await resultCard(page, GROOMER).waitFor({ timeout: 20000 })
  await openProfile(page)
  await checkProfile(page, 'agendamento')
  for (const [width, height] of [[320, 844], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await serviceOption(page, 'Tosa').scrollIntoViewIfNeeded()
    await noOverflow(page, `AC-ui perfil sem rolagem horizontal em ${width}`)
    await shot(page, `perfil-${width}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await serviceOption(page, 'Banho e tosa').click()
  await button(page, 'Agendar serviço').click()
  await petRadio(page, 'Luna').waitFor({ timeout: 20000 })
  const refused = async (name, reason) => await petRadio(page, name).isDisabled() && (await petRadio(page, name).getAttribute('aria-label')).includes(reason) && await textOf(page, reason).count() === 1
  check('AC-04 gato desabilitado, com motivo, no serviço só de cão', await refused('Luna', NO_CATS))
  check('AC-08 pet "Outro" desabilitado, com motivo', await refused('Pipoca', OTHER))
  check('AC-04 o cão continua disponível', await petRadio(page, 'Bob').isEnabled() && await live(page.getByTestId('no-served-pet')).count() === 0)
  await noNull(page, 'AC-07 lista de pets sem "null"')
  await petRadio(page, 'Luna').scrollIntoViewIfNeeded()
  await shot(page, 'pets-recusados-390')
  await page.setViewportSize({ width: 320, height: 844 })
  await noOverflow(page, 'AC-ui lista de pets sem rolagem horizontal em 320')
  await shot(page, 'pets-recusados-320')
  await page.setViewportSize({ width: 390, height: 844 })
  await petRadio(page, 'Bob').click()
  await live(page.getByRole('radio', { name: dayLabel(openDate), exact: true })).click()
  await button(page, /^\d{2}:\d{2}$/).first().waitFor({ timeout: 15000 })
  check('AC-04 cão segue com preço e duração do porte', /Duração: 110 min · R\$ 150,00/.test(await live(page.getByText(/^Duração: /)).first().innerText().then(money)))
  await page.context().close()
}

// --- Agendamento de gato até o envio (AC-04, AC-07) ---
async function bookingFlow(browser) {
  const page = await openPage(browser)
  await openSearch(page, accounts.cats)
  await resultCard(page, GROOMER).waitFor({ timeout: 20000 })
  await openProfile(page)
  await serviceOption(page, 'Banho e tosa').click()
  await button(page, 'Agendar serviço').click()
  const none = live(page.getByTestId('no-served-pet'))
  await none.waitFor({ timeout: 20000 })
  check('AC-04 nenhum pet atendido: motivo e saída', (await none.innerText()).includes('Nenhum dos seus pets pode usar este serviço.') && await button(page, 'Revisar solicitação').isDisabled())
  await shot(page, 'nenhum-pet-atendido-390')
  await none.getByRole('button', { name: 'Escolher outro serviço' }).click()
  await serviceOption(page, 'Banho').waitFor({ timeout: 10000 })
  check('AC-04 "Escolher outro serviço" volta ao perfil', true)
  await serviceOption(page, 'Banho').click()
  await button(page, 'Agendar serviço').click()
  if (await petRadio(page, 'Mia').waitFor({ timeout: 8000 }).then(() => true, () => false)) await petRadio(page, 'Mia').click()
  await live(page.getByLabel('Pet: Mia')).first().waitFor({ timeout: 10000 })
  await live(page.getByRole('radio', { name: dayLabel(openDate), exact: true })).click()
  const slot = button(page, /^\d{2}:\d{2}$/).last()
  await slot.waitFor({ timeout: 15000 })
  const time = await slot.innerText()
  await button(page, time).click()
  check('AC-07 horários com duração e preço de gato', money(await live(page.getByText(/^Duração: /)).first().innerText()).startsWith('Duração: 50 min · R$ 90,00'))
  await noNull(page, 'AC-07 escolha do horário sem "null" nem porte')
  check('AC-07 escolha do horário não cita porte', !/porte/i.test(await visibleText(page)))
  await shot(page, 'horario-gato-390')
  await button(page, 'Revisar solicitação').click()
  await live(page.getByTestId('booking-request-footer')).waitFor({ timeout: 15000 }).catch(() => {})
  await button(page, 'Solicitar agendamento').waitFor({ timeout: 15000 })
  const summary = await visibleText(page)
  check('AC-07 resumo com o preço de gato', summary.includes('R$ 90,00') && summary.includes('Mia'))
  await noNull(page, 'AC-07 resumo sem "null"')

  // O profissional pode mudar o serviço entre a escolha e o envio: a mensagem da API aparece.
  await page.route('**/api/v1/bookings', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, message: NO_CATS }) })
    : route.continue())
  await button(page, 'Solicitar agendamento').click()
  await live(page.getByRole('alert')).filter({ hasText: NO_CATS }).waitFor({ timeout: 10000 })
  check('AC-04 recusa 422 mostra a mensagem da API', true)
  await live(page.getByRole('alert')).filter({ hasText: NO_CATS }).scrollIntoViewIfNeeded()
  await shot(page, 'resumo-recusa-422-390')
  await page.unroute('**/api/v1/bookings')
  await button(page, 'Solicitar agendamento').click()
  await live(page.getByRole('heading', { name: 'Pedido enviado!' })).waitFor({ timeout: 15000 })
  check('AC-ui pedido de gato confirma com o mascote gato', await page.getByTestId('booking-sent-band').filter({ visible: true }).locator('img[src*="AS-21"]').count() === 1)
  await shot(page, 'pedido-enviado-gato-390')
  const stored = (await pool.query('SELECT id, duration_minutes, price_at_booking FROM bookings WHERE pet_id=$1', [pets.mia.id]).catch(async () =>
    pool.query('SELECT * FROM bookings WHERE pet_id=$1', [pets.mia.id]))).rows
  check('AC-07 pedido gravado com 50 min', stored.length === 1 && stored[0].duration_minutes === 50, JSON.stringify(stored.map(row => row.duration_minutes)))
  await page.context().close()
}

const bookingRow = async () => (await pool.query('SELECT to_jsonb(b) AS row FROM bookings b WHERE pet_id=$1', [pets.mia.id])).rows[0].row

// --- Profissional: prévia, ficha, detalhe e reagendamento (AC-05, AC-07, AC-09) ---
async function providerFlow(browser) {
  // O serviço usado no pedido passa a atender só cão depois do pedido.
  const menu = (await request('/providers/menu', accounts.groomer.token)).data
  const keys = ['id', 'service_id', 'custom_name', 'category_id', 'professional_type_id', 'description', 'is_active', 'species', 'prices', 'durations_minutes']
  const page = await openPage(browser)
  await loginProfessional(page)
  await openAccount(page)
  await button(page, 'Perfil público').click()
  await textOf(page, 'Só gatos').waitFor({ timeout: 20000 })
  const own = await visibleText(page)
  check('AC-05 perfil do profissional separa as espécies', own.includes('Só gatos') && own.includes('Só cães') && own.includes('Cão a partir de R$ 80,00') && own.includes('Gato R$ 90,00'))
  await textOf(page, 'Só gatos').scrollIntoViewIfNeeded()
  await shot(page, 'perfil-profissional-390')
  await page.setViewportSize({ width: 320, height: 844 })
  const lines = await textOf(page, 'Banho e tosa').evaluate(node => { const range = document.createRange(); range.selectNodeContents(node); return { rows: range.getClientRects().length, overflow: document.documentElement.scrollWidth > innerWidth } })
  check('AC-ui perfil do profissional legível em 320', lines.rows <= 2 && !lines.overflow, JSON.stringify(lines))
  await textOf(page, 'Só gatos').scrollIntoViewIfNeeded()
  await shot(page, 'perfil-profissional-320')
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Visualizar como tutor').click()
  await textOf(page, 'Você está vendo o perfil como o tutor vê na busca. Nada aqui pode ser editado.').waitFor({ timeout: 20000 })
  await textOf(page, 'Só gatos').waitFor({ timeout: 10000 })
  const preview = await visibleText(page)
  check('AC-05 prévia mostra o que o tutor vê', preview.includes('Só gatos') && preview.includes('Só cães') && preview.includes('Cão a partir de R$ 80,00') && preview.includes('Gato R$ 90,00'))
  await textOf(page, 'Só gatos').scrollIntoViewIfNeeded()
  await shot(page, 'previa-profissional-390')

  await request('/providers/menu', accounts.groomer.token, 'PUT', {
    offers: menu.offers.map(offer => ({ ...Object.fromEntries(keys.map(key => [key, offer[key]])), ...(offer.id === seed.banho ? { species: ['dog'] } : {}) })),
  })
  const before = await bookingRow()
  await page.reload()
  await page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true })).first().click()
  const card = button(page, /^Abrir ficha de .*Mia/)
  await card.first().waitFor({ timeout: 20000 })
  await noNull(page, 'AC-07 solicitações sem "null"')
  await card.first().click()
  await live(page.getByRole('group', { name: 'Pet', exact: true })).waitFor({ timeout: 20000 })
  const profile = await visibleText(page)
  check('AC-07 ficha do gato sem porte nem "null"', profile.includes('Gato') && !/porte/i.test(profile) && !/\bnull\b/.test(profile))
  await shot(page, 'ficha-gato-390')
  await button(page, 'Ver agendamento').click()
  await textOf(page, 'Serviço solicitado').waitFor({ timeout: 20000 })
  const detail = await visibleText(page)
  check('AC-07 detalhe do gato sem porte nem "null"', detail.includes('Gato') && !/porte/i.test(detail) && !/\bnull\b/.test(detail))
  await shot(page, 'detalhe-gato-390')

  await button(page, 'Propor outro horário').click()
  await button(page, 'Enviar novo horário').waitFor({ timeout: 20000 })
  const dates = live(page.getByRole('button', { name: /^(domingo|segunda|terça|quarta|quinta|sexta|sábado|dom|seg|ter|qua|qui|sex|sáb)/i }))
  await dates.nth(3).click()
  const slot = button(page, /^\d{2}:\d{2}$/).first()
  await slot.waitFor({ timeout: 20000 })
  check('AC-09 pedido de gato ainda recebe horários no serviço hoje só de cão', true)
  await slot.click()
  await shot(page, 'reagendar-gato-390')
  const moved = page.waitForResponse(response => /\/bookings\/[^/]+\/schedule/.test(response.url()) && response.request().method() === 'PATCH')
  await button(page, 'Enviar novo horário').click()
  const response = await moved
  const after = await bookingRow()
  const kept = Object.keys(before).filter(key => /price|amount|total|duration/.test(key))
  check('AC-09 reagendar aceito', response.status() === 200 && after.scheduled_at !== before.scheduled_at, `${response.status()} ${before.scheduled_at} → ${after.scheduled_at}`)
  check('AC-09 duração e valor continuam os do pedido', after.duration_minutes === 50 && kept.every(key => JSON.stringify(after[key]) === JSON.stringify(before[key])), kept.map(key => `${key}: ${before[key]} → ${after[key]}`).join(', '))
  await page.context().close()
}

// --- Cadastro do pet (AC-07, AC-08) ---
async function petFlow(browser) {
  const page = await openPage(browser)
  await loginTutor(page, accounts.form)
  await openAccount(page)
  await button(page, 'Meus pets').click()
  await button(page, 'Cadastrar pet').first().click()
  await field(page, 'Nome').fill('Frajola')
  const option = name => live(page.getByRole('radio', { name, exact: true }))
  const sizes = live(page.getByLabel('Porte', { exact: true }))
  await option('Outro').click()
  const hint = live(page.getByTestId('pet-other-species'))
  check('AC-08 cadastro avisa que "Outro" ainda não agenda', (await hint.innerText()).includes(OTHER))
  await hint.scrollIntoViewIfNeeded()
  await shot(page, 'pet-outro-390')
  await option('Cão').click()
  check('AC-08 aviso some ao trocar a espécie', await hint.count() === 0)
  await option('Médio').click()
  await option('Gato').click()
  check('AC-07 gato não tem campo Porte', await option('Médio').count() === 0 && await sizes.count() === 0 && await live(page.getByRole('heading', { name: 'Idade e peso' })).count() === 1)
  await live(page.getByRole('heading', { name: 'Idade e peso' })).scrollIntoViewIfNeeded()
  await shot(page, 'pet-gato-390')
  await page.setViewportSize({ width: 320, height: 844 })
  await noOverflow(page, 'AC-ui cadastro do pet sem rolagem horizontal em 320')
  const labels = await Promise.all(['Cão', 'Gato', 'Outro'].map(name => option(name).getByText(name, { exact: true }).evaluate(node => { const range = document.createRange(); range.selectNodeContents(node); return range.getClientRects().length })))
  check('AC-ui espécies do pet em uma linha de texto em 320', labels.every(lines => lines === 1), labels.join(','))
  const age = await field(page, 'Idade (anos)').boundingBox()
  check('AC-ui campo de idade legível em 320', age.width >= control.touch, JSON.stringify(age))
  await shot(page, 'pet-gato-320')
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot(page, 'pet-gato-1440')
  await page.setViewportSize({ width: 390, height: 844 })

  await option('Cão').click()
  check('AC-07 voltar para cão pede o porte de novo', await option('Médio').getAttribute('aria-checked') === 'false')
  await live(page.getByRole('checkbox', { name: 'Sem raça definida (SRD)', exact: true })).click()
  await field(page, 'Idade (anos)').fill('3')
  await fillPetWeight(page, '4,2')
  await live(page.getByTestId('pet-vaccination')).getByRole('radio', { name: 'Sim', exact: true }).click()
  await attachPetPhoto(page)
  const posts = []
  page.on('request', item => { if (item.method() === 'POST' && /\/api\/v1\/pets$/.test(item.url())) posts.push(item.postDataJSON()) })
  await page.getByTestId('pet-form-save').click()
  // A mensagem aparece no campo e no aviso; o campo vem primeiro.
  await textOf(page, 'Informe o porte').first().waitFor({ timeout: 10000 })
  check('AC-07 cão sem porte não é enviado', posts.length === 0)
  const error = await textOf(page, 'Informe o porte').first().evaluate(node => getComputedStyle(node).color)
  check('AC-ui erro do porte com a cor de erro', error === color.feedback.error, error)
  await option('Gato').click()
  await page.getByTestId('pet-form-save').click()
  await textOf(page, 'Frajola').waitFor({ timeout: 15000 })
  check('AC-07 gato é enviado sem porte', posts.length === 1 && posts[0].species === 'cat' && posts[0].size == null, JSON.stringify(posts.map(({ species, size }) => ({ species, size }))))
  const card = money(await textOf(page, 'Frajola').locator('xpath=..').innerText())
  check('AC-07 cartão do gato sem porte nem "null"', card.includes('Gato · 4,2 kg') && !/null|Pequeno|Médio|Grande/.test(card), card)
  await shot(page, 'meus-pets-gato-390')
  await page.context().close()
}

let browser
try {
  await setup()
  browser = await launchBrowser()
  await menuFlow(browser)
  await searchFlow(browser)
  await profileFlow(browser)
  await bookingFlow(browser)
  await providerFlow(browser)
  await petFlow(browser)
} catch (error) {
  for (const context of browser?.contexts() ?? []) {
    for (const page of context.pages()) await saveScreenshot(page, evidenceFile(plan, 'falha-cat-species.png')).catch(() => {})
  }
  run.fail(error)
} finally {
  await pool.end()
  await run.finish(browser)
}
