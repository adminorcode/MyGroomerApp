// Plano 038: área de atendimento por raio, bairros e cidades (cadastro, edição, busca, pedido e perfil público).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  apiUrl, appUrl, checkContrast, evidenceFile, gateRoute, launchBrowser, loginProfessional, loginTutor,
  openAccount, openPage, saveScreenshot, startRun,
} from './harness.mjs'
import { color, control } from './tokens.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))

const plan = '038-cobertura-outra-cidade'
const session = startRun({ command: 'node e2e/service-area.mjs', evidence: evidenceFile(plan, 'service-area.log') })
const { check } = session
const shots = evidenceFile(plan, 'ui-review')
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const providerId = '10000000-0000-4000-8000-000000000003'
const offerId = '10000000-0000-4000-8000-000000000011'
const providerName = 'Groomer de Teste'

const base = { latitude: -23.561414, longitude: -46.655881 }
// Sugestões fixas: a lista da Geoapify é externa. Uma consulta real é conferida em separado.
const catalog = [
  { kind: 'district', name: 'Moema', city: 'São Paulo', state: 'SP', latitude: -23.6011, longitude: -46.6634 },
  { kind: 'district', name: 'Consolação', city: 'São Paulo', state: 'SP', latitude: -23.5516, longitude: -46.656 },
  { kind: 'city', name: 'Santo André', city: 'Santo André', state: 'SP', latitude: -23.6637, longitude: -46.5383 },
  { kind: 'city', name: 'Campinas', city: 'Campinas', state: 'SP', latitude: -22.9056, longitude: -47.0608 },
]
// Endereços do tutor, com o lugar já no cache da API: o resultado não depende do mapa externo.
const addresses = {
  moema: { label: 'Alameda de Teste Moema, 10', latitude: -23.6011, longitude: -46.6634, districts: ['Moema'], city: 'São Paulo' },
  consolacao: { label: 'Rua de Teste Consolação, 20', latitude: -23.5516, longitude: -46.656, districts: ['Consolação'], city: 'São Paulo' },
  santoAndre: { label: 'Rua de Teste Santo André, 30', latitude: -23.6637, longitude: -46.5383, districts: ['Centro'], city: 'Santo André' },
  near: { label: 'Rua de Teste Bela Vista, 40', latitude: -23.565, longitude: -46.648, districts: ['Bela Vista'], city: 'São Paulo' },
  unnamed: { label: 'Rua de Teste Sem Bairro, 50', latitude: -23.57, longitude: -46.65, districts: [], city: 'São Paulo' },
}
const area = (name, mode) => {
  const { kind, city, state } = catalog.find(item => item.name === name)
  return { kind, name, city, state, mode }
}

let travelGap = null
const created = []
let tutorAddresses = null
let tutorToken
let providerToken

async function request(route, method = 'GET', body, token = providerToken) {
  const response = await fetch(`${apiUrl}/api/v1${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  const text = await response.text()
  const parsed = text ? JSON.parse(text) : null
  if (!response.ok) throw new Error(`${method} ${route} ${response.status} ${text}`)
  return parsed
}

const saveArea = overrides => request('/providers/service-location', 'PUT', {
  address: 'Avenida Paulista, São Paulo', postal_code: '01310100', complement: null, ...base,
  radius_enabled: true, radius_km: 3, areas: [], travel_fee_mode: 'included', ...overrides,
})

const setWeekdays = async weekdays => {
  await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
  for (const weekday of weekdays) {
    await pool.query('INSERT INTO provider_weekdays(provider_id, weekday, start_minute, end_minute) VALUES ($1,$2,540,1080)', [providerId, weekday])
  }
}

async function shot(page, name, locator) {
  if (locator) await locator.first().evaluate(element => element.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(250)
  await saveScreenshot(page, path.join(shots, `${name}.png`))
}

const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const isDisabled = locator => locator.evaluate(element => element.getAttribute('aria-disabled') === 'true' || element.hasAttribute('disabled'))
const visible = locator => locator.filter({ visible: true })

async function waitState(locator, disabled) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await isDisabled(locator) === disabled) return true
    await locator.page().waitForTimeout(200)
  }
  return false
}

const suggestionGate = { mode: 'fixture', queries: [] }
async function routeSuggestions(page) {
  await page.route('**/api/v1/providers/area-suggestions?**', async route => {
    const query = new URL(route.request().url()).searchParams
    suggestionGate.queries.push(query)
    if (suggestionGate.mode === 'real') return route.continue()
    if (suggestionGate.mode === 'offline') return route.abort('internetdisconnected')
    if (suggestionGate.mode === 'fail') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Mapa temporariamente indisponível. Tente novamente.' }) })
    if (suggestionGate.mode === 'slow') await new Promise(resolve => setTimeout(resolve, 1500))
    const typed = query.get('q').toLowerCase()
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: catalog.filter(item => item.name.toLowerCase().startsWith(typed)) }) })
  })
}

const include = page => visible(page.getByTestId('service-area-include'))
const exclude = page => visible(page.getByTestId('service-area-exclude'))
const search = (section, name) => section.getByRole('combobox', { name })
async function pick(section, field, typed, option) {
  await search(section, field).fill(typed)
  await section.getByRole('option', { name: option }).click()
}

async function setupFlow(browser) {
  await setWeekdays([])
  const page = await openPage(browser)
  await routeSuggestions(page)
  await loginProfessional(page)
  const tab = page.getByRole('tab', { name: 'Serviços' })
  await tab.waitFor({ timeout: 20000 })
  await tab.click()
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor({ timeout: 20000 })
  const next = visible(page.getByRole('button', { name: 'Continuar', exact: true }))
  await waitState(next, false)
  await next.click()
  const cep = page.getByRole('textbox', { name: 'CEP' })
  await cep.waitFor({ timeout: 20000 })
  const toggle = visible(page.getByTestId('service-area-toggle'))
  await waitState(next, false)

  check('AC-14 seção fechada no cadastro sem ajustes', await toggle.getAttribute('aria-expanded') === 'false' && await page.getByTestId('service-area-include').count() === 0)
  await shot(page, 'cadastro-fechada-390', toggle)

  await cep.fill('')
  check('AC-03 sem CEP não continua', await waitState(next, true))
  await cep.pressSequentially('0131010')
  await cep.blur()
  await page.getByText('CEP incompleto. Informe os oito dígitos.', { exact: true }).waitFor({ timeout: 5000 })
  check('AC-mascara CEP mascara e recusa valor incompleto', await cep.inputValue() === '01310-10' && await isDisabled(next), await cep.inputValue())
  await shot(page, 'cadastro-cep-incompleto-390', cep)
  await cep.press('End')
  await cep.pressSequentially('0')
  check('AC-mascara CEP completo libera', await cep.inputValue() === '01310-100' && await waitState(next, false))

  await page.getByRole('radio', { name: '3 km', exact: true }).click()
  await toggle.click()
  await include(page).waitFor()
  check('AC-14 a seção abre pelo título', await toggle.getAttribute('aria-expanded') === 'true')

  // AC-02 e AC-03: raio desligado.
  const radius = visible(page.getByRole('switch', { name: 'Usar raio a partir do endereço' }))
  await radius.click()
  await page.getByTitle(/raio desligado/).waitFor({ timeout: 15000 })
  const frame = page.frameLocator('iframe[title*="raio desligado"]')
  check('AC-02 desligar esconde as opções e o círculo', await page.getByRole('radiogroup', { name: 'Raio de atendimento' }).count() === 0 && await frame.locator('.mg-radius').count() === 0)
  const missing = visible(page.getByTestId('service-area-missing'))
  check('AC-03 raio desligado sem inclusão bloqueia com o motivo', await waitState(next, true) && await missing.isVisible())
  await shot(page, 'cadastro-raio-desligado-390', missing)
  await pick(exclude(page), 'Excluir bairro', 'Conso', /^Consolação/)
  check('AC-03 só exclusão não basta', await isDisabled(next) && await missing.isVisible())
  await pick(include(page), 'Incluir bairro ou cidade', 'Moema', /^Moema/)
  check('AC-03 uma inclusão libera', await waitState(next, false) && await missing.count() === 0)

  await next.click()
  await visible(page.getByText('Passo 4 de 5 · Horários', { exact: true })).waitFor({ timeout: 25000 })
  await waitState(next, false)
  await visible(page.getByText('30 min', { exact: true })).first().click()
  await next.click()
  const review = visible(page.getByTestId('setup-review'))
  await page.getByRole('heading', { name: 'Tudo pronto?' }).waitFor({ timeout: 25000 })
  check('AC-14 a revisão resume a área sem raio',
    await page.getByText(/^Sem raio · /).isVisible() && await page.getByText('Atende Moema', { exact: true }).isVisible() && await page.getByText('Não atende Consolação', { exact: true }).isVisible(),
    await review.count() ? (await review.innerText()).slice(0, 400) : '')
  await shot(page, 'revisao-raio-desligado-390', page.getByText('Atende Moema', { exact: true }))
  await page.context().close()
  // O tutor só encontra quem tem dia ligado.
  await setWeekdays([0, 1, 2, 3, 4, 5, 6])
}

async function openEditor(page) {
  await openAccount(page)
  await page.getByRole('button', { name: 'Perfil público' }).click()
  await page.getByRole('button', { name: 'Editar área' }).click({ timeout: 20000 })
  await include(page).waitFor({ timeout: 20000 })
}

async function editFlow(browser) {
  const page = await openPage(browser)
  await routeSuggestions(page)
  await loginProfessional(page)
  await openEditor(page)
  const save = visible(page.getByRole('button', { name: 'Salvar', exact: true }))
  const toggle = visible(page.getByTestId('service-area-toggle'))
  check('AC-14 seção aberta na edição', await toggle.getAttribute('aria-expanded') === 'true')
  check('AC-01 a lista gravada no cadastro volta', await include(page).getByRole('button', { name: 'Remover Moema, São Paulo - SP' }).isVisible() && await exclude(page).getByRole('button', { name: 'Remover Consolação, São Paulo - SP' }).isVisible())

  const radius = visible(page.getByRole('switch', { name: 'Usar raio a partir do endereço' }))
  check('AC-02 o raio continua desligado ao reabrir', await radius.getAttribute('aria-checked') === 'false')
  await radius.click()
  await page.getByRole('radio', { name: '3 km, selecionado' }).waitFor({ timeout: 5000 })
  await page.getByTitle(/raio de 3 km/).waitFor({ timeout: 15000 })
  check('AC-02 religar traz o último raio', true)
  await checkContrast(page, visible(page.getByText('Também atendo', { exact: true })), 'AC-ui tema claro na seção', check)

  // Estados da busca de lugares.
  const field = search(include(page), 'Incluir bairro ou cidade')
  await field.fill('Mo')
  // Mais que a espera de digitação (300 ms): sem isso a consulta indevida ainda não teria saído.
  await page.waitForTimeout(700)
  check('AC-ui menos de 3 letras orienta e não consulta', await page.getByText('Digite ao menos 3 letras.', { exact: true }).isVisible() && !suggestionGate.queries.some(query => query.get('q') === 'Mo'))
  suggestionGate.mode = 'slow'
  await field.fill('Santo')
  await page.getByRole('progressbar', { name: 'Buscando bairros e cidades' }).waitFor({ timeout: 5000 })
  check('AC-ui carregando sugestões', true)
  await shot(page, 'sugestao-carregando-390', field)
  const option = include(page).getByRole('option', { name: 'Santo André - SP, cidade inteira' })
  await option.waitFor({ timeout: 10000 })
  check('AC-01 sugestão mostra nome, UF e que é cidade', await option.getByText('Santo André - SP', { exact: true }).isVisible() && await option.getByText('Cidade inteira', { exact: true }).isVisible())
  const optionBox = await option.boundingBox()
  const fieldBox = await field.boundingBox()
  const gap = optionBox.y - (fieldBox.y + fieldBox.height)
  const onTop = await option.evaluate(element => {
    element.scrollIntoView({ block: 'center' })
    const { left, top, width, height } = element.getBoundingClientRect()
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  })
  check('AC-ui lista colada ao campo, por cima do que vem depois', gap >= 0 && gap <= 12 && onTop, `distância ${gap}, por cima ${onTop}`)
  check('AC-ui opção tocável', optionBox.height >= control.touch, `${optionBox.height}`)
  await shot(page, 'sugestao-lista-390', option)
  check('AC-ui sugestões priorizam a base', suggestionGate.queries.at(-1).get('latitude') === String(base.latitude))
  await option.click()
  suggestionGate.mode = 'fail'
  await field.fill('Campin')
  await include(page).getByText('Mapa temporariamente indisponível. Tente novamente.', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-ui erro da sugestão com nova tentativa', await include(page).getByRole('button', { name: 'Tentar de novo' }).isVisible())
  await shot(page, 'sugestao-erro-390', field)
  suggestionGate.mode = 'fixture'
  await include(page).getByRole('button', { name: 'Tentar de novo' }).click()

  // AC-13: item distante.
  const campinas = include(page).getByRole('option', { name: /^Campinas - SP/ })
  await campinas.click({ timeout: 10000 })
  const far = visible(page.getByTestId('service-area-include-far'))
  await far.waitFor()
  check('AC-13 distância aproximada antes de incluir', /Campinas - SP fica a cerca de 8\d km/.test(await far.innerText()), await far.innerText())
  await shot(page, 'distante-390', far)
  await save.click()
  const farWarning = page.getByText('Adicione ou cancele o lugar distante antes de continuar.', { exact: true })
  await farWarning.waitFor({ timeout: 5000 })
  check('AC-13 salvar com a confirmação aberta avisa junto do botão e não grava', await far.isVisible() && await farWarning.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect()
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  }))
  await shot(page, 'distante-pendente-390', far)
  await toggle.click()
  await page.waitForTimeout(400)
  check('AC-13 a seção não fecha com a confirmação aberta', await toggle.getAttribute('aria-expanded') === 'true' && await far.isVisible() && await farWarning.isVisible())
  await far.getByRole('button', { name: 'Cancelar' }).click()
  const campinasChip = include(page).getByRole('button', { name: 'Remover Campinas - SP' })
  check('AC-13 cancelar não inclui', await campinasChip.count() === 0 && await farWarning.count() === 0)
  await field.fill('Campin')
  await campinas.click({ timeout: 10000 })
  await far.getByRole('button', { name: 'Adicionar Campinas - SP' }).click()
  check('AC-13 confirmar inclui', await campinasChip.isVisible())
  await campinasChip.click()
  check('AC-01 item removido', await campinasChip.count() === 0)

  // Só com teclado: Tab chega à opção, a lista continua aberta e Enter escolhe.
  await field.fill('Campin')
  await campinas.waitFor({ timeout: 10000 })
  await field.press('Tab')
  await page.waitForTimeout(500)
  check('AC-ui Tab leva à opção com a lista aberta', await campinas.evaluate(element => element === document.activeElement))
  await page.keyboard.press('Enter')
  await far.waitFor({ timeout: 5000 })
  check('AC-ui Enter escolhe a opção', true)
  await far.getByRole('button', { name: 'Cancelar' }).click()
  // setOffline avisa o app que a rede caiu; a rota interceptada precisa falhar à parte.
  suggestionGate.mode = 'offline'
  await page.context().setOffline(true)
  await field.fill('Sorocaba')
  await include(page).getByRole('button', { name: 'Tentar de novo' }).waitFor({ timeout: 10000 })
  check('AC-ui sem conexão mostra falha, não lista vazia', await page.getByText('Nenhum bairro ou cidade encontrado.', { exact: true }).count() === 0)
  await page.context().setOffline(false)
  suggestionGate.mode = 'fixture'

  await field.fill('Zzz')
  await page.getByText('Nenhum bairro ou cidade encontrado.', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-ui sem resultado', true)
  await shot(page, 'sugestao-vazia-390', field)
  await field.fill('Conso')
  await include(page).getByText('Este lugar já está nas suas listas.', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-01 item de uma lista não é oferecido na outra', await include(page).getByRole('option').count() === 0)
  await field.fill('')
  const excludeField = search(exclude(page), 'Excluir bairro')
  await excludeField.fill('Campin')
  await exclude(page).getByText('Nenhum bairro encontrado.', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-01 só bairro pode ser excluído', true)
  await excludeField.fill('')

  const chip = include(page).getByRole('button', { name: 'Remover Moema, São Paulo - SP' })
  const chipBox = await chip.boundingBox()
  check('AC-ui item removível tocável', chipBox.height >= control.touch, `${chipBox.height}`)
  check('AC-ui seleção não usa rosa', await chip.evaluate(element => getComputedStyle(element.firstElementChild).borderColor) !== color.action.primary)
  await shot(page, 'edicao-listas-390', include(page))
  for (const [width, height] of [[320, 740], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    check(`AC-ui sem rolagem lateral em ${width}`, await noSideScroll(page))
    const chips = page.getByRole('radiogroup', { name: 'Raio de atendimento' }).getByText(/km$/)
    check(`AC-ui raios sem texto cortado em ${width}`, await chips.count() === 4 && await chips.evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth)))
    await shot(page, `edicao-raios-${width}`, page.getByRole('radiogroup', { name: 'Raio de atendimento' }))
    await shot(page, `edicao-listas-${width}`, include(page))
    await shot(page, `edicao-excluir-${width}`, exclude(page))
  }
  await page.setViewportSize({ width: 390, height: 844 })

  // Consulta real, sem interceptar.
  suggestionGate.mode = 'real'
  await field.fill('Pinheiros')
  const real = include(page).getByRole('option', { name: /^Pinheiros, São Paulo - SP/ })
  await real.waitFor({ timeout: 15000 })
  check('AC-01 a API real sugere bairro com cidade e UF', true)
  await field.fill('')
  suggestionGate.mode = 'fixture'

  await waitState(save, false)
  await save.click()
  const box = visible(page.getByTestId('public-area'))
  await box.getByText('Raio de até 3 km', { exact: true }).waitFor({ timeout: 20000 })
  const text = await box.innerText()
  check('AC-11 editor mostra raio, bairro da base e inclusões', text.includes('Cerqueira César, São Paulo - SP') && text.includes('Moema, São Paulo - SP') && text.includes('Santo André - SP'), text)
  check('AC-12 editor não mostra exclusão nem rua', !text.includes('Consolação') && !text.includes('Paulista'), text)
  await shot(page, 'editor-perfil-390', box)
  await visible(page.getByRole('button', { name: 'Editar área' })).click()
  await include(page).waitFor({ timeout: 20000 })
  check('AC-01 a lista salva volta ao reabrir', await include(page).getByRole('button', { name: /^Remover / }).count() === 2 && await exclude(page).getByRole('button', { name: /^Remover / }).count() === 1)
  await page.context().close()
}

// Ponto sem CEP: o CEP digitado completa o endereço e não move o ponto.
async function postalFlow(browser) {
  await pool.query('UPDATE providers SET base_postal_code = NULL WHERE id = $1', [providerId])
  const page = await openPage(browser)
  const picked = { address: 'Rua sem CEP no Mapa, 77 - São Paulo', label: 'Rua sem CEP no Mapa, 77 - São Paulo', postal_code: null, latitude: -23.5701, longitude: -46.6602 }
  await page.route('**/providers/service-location/autocomplete?**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [picked] }) }))
  await loginProfessional(page)
  await openEditor(page)
  const save = visible(page.getByRole('button', { name: 'Salvar', exact: true }))
  const cep = page.getByRole('textbox', { name: 'CEP' })
  const address = page.getByRole('combobox', { name: 'Endereço-base' })
  const fillCep = async () => {
    const looked = page.waitForResponse(response => response.url().includes('/service-location/postal-code'))
    await cep.fill('01310100')
    await looked
    await page.waitForTimeout(300)
  }
  const stored = async () => (await pool.query('SELECT base_address, base_postal_code, base_latitude::float AS latitude, base_longitude::float AS longitude FROM providers WHERE id = $1', [providerId])).rows[0]
  const before = await stored()
  check('AC-03 base antiga sem CEP pede o CEP', await waitState(save, true) && await page.getByText('Informe o CEP deste endereço para continuar', { exact: true }).isVisible())
  await shot(page, 'edicao-sem-cep-390', cep)
  await fillCep()
  check('AC-03 o CEP completa a base antiga sem trocar o endereço', await address.inputValue() === before.base_address, await address.inputValue())
  await address.fill('Rua sem CEP')
  await page.getByRole('option', { name: picked.label }).click({ timeout: 10000 })
  check('AC-03 sugestão sem CEP limpa o CEP do endereço anterior', await cep.inputValue() === '' && await waitState(save, true))
  await fillCep()
  check('AC-03 o CEP não troca o endereço escolhido', await address.inputValue() === picked.address, await address.inputValue())
  check('AC-03 mostra de onde é o CEP digitado', await page.getByText(/^CEP de .*O endereço-base e o ponto não mudaram\.$/).isVisible())
  await shot(page, 'edicao-cep-completa-390', cep)
  await page.route('**/service-location/postal-code?**', route => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Não foi possível localizar este CEP.' }) }))
  await cep.fill('99999999')
  await page.getByText('Não foi possível localizar este CEP.', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-03 CEP não localizado bloqueia salvar', await waitState(save, true))
  await page.unroute('**/service-location/postal-code?**')
  await fillCep()
  await waitState(save, false)
  await save.click()
  await visible(page.getByTestId('public-area')).waitFor({ timeout: 20000 })
  const after = await stored()
  check('AC-03 grava o ponto escolhido com o CEP digitado', after.base_address === picked.address && after.base_postal_code === '01310100' && after.latitude === picked.latitude && after.longitude === picked.longitude, JSON.stringify(after))
  await page.context().close()
  await saveArea({ areas: [area('Moema', 'include'), area('Santo André', 'include'), area('Consolação', 'exclude')] })
}

async function searchFrom(page, key) {
  const { label, latitude, longitude } = addresses[key]
  const saved = (await request('/customer-addresses', 'GET', undefined, tutorToken)).data ?? []
  const existing = saved.find(item => item.address === label)
  if (existing) await request(`/customer-addresses/${existing.id}`, 'PATCH', { is_default: true }, tutorToken)
  else await request('/customer-addresses', 'POST', { label: 'other', address: label, latitude, longitude, is_default: true }, tutorToken)
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Buscar um serviço' }).click({ timeout: 20000 })
  await page.getByText(label).first().waitFor({ timeout: 15000 })
  const card = visible(page.getByRole('button', { name: new RegExp(providerName) })).first()
  const empty = visible(page.getByText('Nenhum profissional atende cães neste endereço.')).first()
  await card.or(empty).first().waitFor({ timeout: 20000 })
  return await card.count() > 0
}

async function searchFlow(browser) {
  const page = await openPage(browser)
  const gate = { fail: false, delayMs: 0 }
  await loginTutor(page)
  check('AC-04 bairro incluído fora do raio lista o profissional', await searchFrom(page, 'moema'))
  await shot(page, 'busca-bairro-incluido-390')
  check('AC-04 cidade incluída lista o profissional', await searchFrom(page, 'santoAndre'))
  check('AC-05 bairro excluído dentro do raio não lista', !await searchFrom(page, 'consolacao'))
  await shot(page, 'busca-bairro-excluido-390')
  check('AC-04 dentro do raio lista', await searchFrom(page, 'near'))
  check('AC-08 sem bairro, some quem excluiu bairro nesta cidade', !await searchFrom(page, 'unnamed'))
  await saveArea({ areas: [area('Moema', 'include')] })
  check('AC-08 sem bairro, continua quem não excluiu', await searchFrom(page, 'unnamed'))
  await saveArea({ radius_enabled: false, areas: [area('Moema', 'include')] })
  check('AC-07 raio desligado: endereço próximo fora da lista não mostra', !await searchFrom(page, 'near'))
  check('AC-07 raio desligado: bairro incluído mostra', await searchFrom(page, 'moema'))

  await gateRoute(page, '**/api/v1/providers/coverage?**', gate)
  gate.fail = true
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Buscar um serviço' }).click({ timeout: 20000 })
  await visible(page.getByRole('button', { name: 'Tentar novamente' })).first().waitFor({ timeout: 20000 })
  check('AC-ui erro da busca do tutor', true)
  gate.fail = false
  gate.delayMs = 1500
  await visible(page.getByRole('button', { name: 'Tentar novamente' })).first().click()
  await visible(page.getByText('Buscando profissionais', { exact: true })).first().waitFor({ timeout: 5000 })
  check('AC-ui busca carregando ainda sem cartão', await page.getByRole('button', { name: new RegExp(providerName) }).count() === 0)
  await page.getByRole('button', { name: new RegExp(providerName) }).first().waitFor({ timeout: 20000 })
  gate.delayMs = 0

  // Perfil público com o raio desligado.
  await visible(page.getByRole('button', { name: new RegExp(providerName) })).first().click()
  const box = visible(page.getByTestId('public-area'))
  await box.waitFor({ timeout: 20000 })
  const off = await box.innerText()
  check('AC-11 perfil com raio desligado mostra base e inclusões', !/Raio/.test(off) && off.includes('Base em Cerqueira César, São Paulo - SP') && off.includes('Atende em') && off.includes('Moema, São Paulo - SP'), off)
  await shot(page, 'perfil-raio-desligado-390', box)

  await saveArea({ areas: [area('Moema', 'include'), area('Santo André', 'include'), area('Consolação', 'exclude')] })
  const response = page.waitForResponse(item => /\/providers\/[^/]+\/profile/.test(item.url()) && item.status() === 200)
  await searchFrom(page, 'moema')
  await visible(page.getByRole('button', { name: new RegExp(providerName) })).first().click()
  const payload = await (await response).text()
  await box.getByText('Raio de até 3 km', { exact: true }).waitFor({ timeout: 20000 })
  const on = await box.innerText()
  check('AC-11 perfil com raio e inclusões', on.includes('Cerqueira César, São Paulo - SP') && on.includes('Moema, São Paulo - SP') && on.includes('Santo André - SP'), on)
  check('AC-12 sem rua, CEP, coordenada nem exclusão, inclusive na resposta', ['Paulista', '01310', 'Consolação', '-23.56', 'exclude'].every(secret => !payload.includes(secret) && !on.includes(secret)))
  for (const [width, height] of [[390, 844], [320, 740], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    check(`AC-ui perfil sem rolagem lateral em ${width}`, await noSideScroll(page))
    await shot(page, `perfil-publico-${width}`, box)
  }
  await page.context().close()
}

async function bookingFlow(browser) {
  await saveArea({ areas: [area('Moema', 'exclude')] })
  const pet = (await request('/pets', 'GET', undefined, tutorToken)).data[0]
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + 7 * 86400000))
  const book = async key => {
    const { label, latitude, longitude } = addresses[key]
    const query = new URLSearchParams({ provider_service_id: offerId, pet_id: pet.id, date, customer_latitude: latitude, customer_longitude: longitude })
    const slots = (await request(`/bookings/slots?${query}`, 'GET', undefined, tutorToken)).data.slots
    return (await request('/bookings', 'POST', {
      pet_id: pet.id, provider_service_id: offerId, scheduled_at: slots[0], customer_location: label, customer_latitude: latitude, customer_longitude: longitude,
    }, tutorToken)).data.booking
  }
  const outside = await book('santoAndre')
  created.push(outside.id)
  created.push((await book('unnamed')).id)
  created.push((await book('near')).id)

  const page = await openPage(browser)
  await loginProfessional(page)
  const openRequests = async () => {
    await page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true })).first().click()
    await page.getByText('Solicitações recebidas', { exact: true }).waitFor({ timeout: 15000 })
  }
  await openRequests()
  const cardOf = key => page.getByRole('article').filter({ hasText: addresses[key].label })
  const notice = cardOf('santoAndre').getByTestId('request-card-area')
  await notice.waitFor({ timeout: 15000 })
  check('AC-10 pedido fora da área avisa na lista', await notice.getByText('Fora da sua área de atendimento', { exact: true }).isVisible())
  check('AC-10 bairro não identificado avisa na lista', await cardOf('unnamed').getByText('Bairro não identificado', { exact: true }).isVisible())
  check('AC-10 pedido dentro da área não tem aviso', await cardOf('near').getByTestId('request-card-area').count() === 0)
  check('AC-ui aviso usa a cor de atenção do design system', await notice.evaluate(element => getComputedStyle(element).backgroundColor) === color.feedback.warningSurface)
  for (const [width, height] of [[390, 844], [320, 740], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    check(`AC-ui solicitações sem rolagem lateral em ${width}`, await noSideScroll(page))
    await shot(page, `pedido-fora-${width}`, notice)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'pedido-sem-bairro-390', cardOf('unnamed').getByTestId('request-card-area'))

  await cardOf('santoAndre').getByRole('button', { name: /^Abrir ficha/ }).click()
  await page.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
  const detail = page.getByTestId('booking-detail-area')
  await detail.waitFor({ timeout: 15000 })
  check('AC-10 detalhe mostra o aviso', await detail.getByText('Fora da sua área de atendimento', { exact: true }).isVisible())
  await shot(page, 'detalhe-fora-390', detail)
  const accepted = page.waitForResponse(item => item.url().includes(outside.id) && ['PATCH', 'POST', 'PUT'].includes(item.request().method()))
  await page.getByRole('button', { name: 'Aceitar agendamento', exact: true }).click()
  check('AC-10 o profissional aceita mesmo fora da área', (await accepted).status() === 200)
  await page.context().close()

  const tutor = await openPage(browser)
  await loginTutor(tutor)
  const bodies = []
  tutor.on('response', response => {
    if (response.url().includes('/api/v1/bookings')) bodies.push(response.text().catch(() => ''))
  })
  await tutor.getByRole('tab', { name: 'Agendamentos', exact: true }).click()
  await tutor.getByText('Meus agendamentos', { exact: true }).last().waitFor({ timeout: 15000 })
  await visible(tutor.getByText(addresses.santoAndre.label)).or(visible(tutor.getByText(providerName))).first().waitFor({ timeout: 15000 })
  const direct = JSON.stringify(await request(`/bookings/${outside.id}`, 'GET', undefined, tutorToken))
  const received = (await Promise.all(bodies)).join('') + direct
  check('AC-10 tutor não recebe nem vê a situação da área', bodies.length > 0 && !received.includes('area_status') && await tutor.getByText(/Fora da sua área|Bairro não identificado/).count() === 0)
  await tutor.context().close()
}

// Apaga só o que esta execução criou e devolve o endereço padrão do tutor.
async function cleanTutor() {
  await pool.query('DELETE FROM bookings WHERE id = ANY($1::uuid[])', [created])
  if (!tutorAddresses) return
  const kept = new Set(tutorAddresses.map(item => item.id))
  const current = (await request('/customer-addresses', 'GET', undefined, tutorToken)).data ?? []
  const previous = tutorAddresses.find(item => item.is_default)
  if (previous) await request(`/customer-addresses/${previous.id}`, 'PATCH', { is_default: true }, tutorToken)
  const extra = current.filter(item => !kept.has(item.id)).map(item => item.id)
  await pool.query('DELETE FROM customer_addresses WHERE id = ANY($1::uuid[])', [extra])
}

async function run() {
  mkdirSync(shots, { recursive: true })
  const signIn = async email => (await request('/auth/login', 'POST', { email, password: 'admin' }, null)).token
  tutorToken = await signIn('tutor@email.com')
  providerToken = await signIn('groomer@email.com')
  for (const place of [...Object.values(addresses), { ...base, districts: ['Cerqueira César'], city: 'São Paulo' }]) {
    await pool.query(`INSERT INTO geocode_place_cache(latitude, longitude, districts, city, state) VALUES (round($1::numeric,4), round($2::numeric,4), $3, $4, 'SP')
      ON CONFLICT (latitude, longitude) DO UPDATE SET districts = EXCLUDED.districts, city = EXCLUDED.city, state = EXCLUDED.state, created_at = NOW()`,
    [place.latitude, place.longitude, place.districts, place.city])
  }
  travelGap = (await pool.query('SELECT travel_gap_minutes FROM providers WHERE id = $1', [providerId])).rows[0].travel_gap_minutes
  tutorAddresses = (await request('/customer-addresses', 'GET', undefined, tutorToken)).data ?? []
  const browser = await launchBrowser()
  try {
    await setupFlow(browser)
    await editFlow(browser)
    await postalFlow(browser)
    await searchFlow(browser)
    await bookingFlow(browser)
  } catch (error) {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) await page.screenshot({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '.slots', 'service-area-falha.png') }).catch(() => {})
    }
    throw error
  } finally {
    await browser.close()
  }
}

run()
  .catch(error => session.fail(error))
  .finally(async () => {
    // Estado do seed: raio ligado em 8 km e sem itens.
    await saveArea({ radius_km: 8 }).catch(error => session.fail(error))
    await setWeekdays([0]).catch(error => session.fail(error))
    await pool.query('UPDATE providers SET travel_gap_minutes = $2 WHERE id = $1', [providerId, travelGap]).catch(error => session.fail(error))
    await cleanTutor().catch(error => session.fail(error))
    await pool.end()
    await session.finish()
  })
