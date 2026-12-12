import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { evidenceFile, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

// Plano 057 parte B: área de atendimento (passo 3) no padrão v1.1.
const plan = '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-29-endereco-base.mjs',
  evidence: evidenceFile(plan, 'mix-29-endereco-base.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/b-${name}.png`))

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const providerId = '10000000-0000-4000-8000-000000000003'
let snapshot

const SERVICE_LOCATION = '**/api/v1/providers/service-location'
const MAP_TILES = '**/providers/service-location/map-tiles**'
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary #C42D6F
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary (seleção D-04)
const BORDER = 'rgb(230, 222, 218)' // border.subtle
const BAND = 'rgb(251, 241, 236)' // surface.band
const WHITE = 'rgb(255, 255, 255)'
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const DISABLED_SURFACE = 'rgb(239, 232, 228)' // state.disabledSurface
const DISABLED_TEXT = 'rgb(119, 111, 113)' // state.disabledText
const MAP_FRAME = 'iframe[title*="Mapa do atendimento"]'

async function capture() {
  const current = await pool.query(
    `SELECT base_address, base_postal_code, base_complement, base_latitude, base_longitude,
            radius_km, travel_fee_mode, travel_fee_per_km
     FROM providers WHERE id = $1`,
    [providerId],
  )
  snapshot = current.rows[0]
  // Sem dia ligado, a aba Serviços abre a configuração em passos (setupReady falso).
  weekdayRows = (await pool.query('SELECT weekday, start_minute, end_minute, break_start_minute, break_end_minute FROM provider_weekdays WHERE provider_id = $1', [providerId])).rows
  await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
}
let weekdayRows = []

async function restore() {
  if (!snapshot) return
  await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
  for (const day of weekdayRows) {
    await pool.query(
      'INSERT INTO provider_weekdays (provider_id, weekday, start_minute, end_minute, break_start_minute, break_end_minute) VALUES ($1, $2, $3, $4, $5, $6)',
      [providerId, day.weekday, day.start_minute, day.end_minute, day.break_start_minute, day.break_end_minute],
    )
  }
  await pool.query(
    `UPDATE providers SET
        base_address = $2,
        base_postal_code = $3,
        base_complement = $4,
        base_latitude = $5,
        base_longitude = $6,
        radius_km = $7,
        travel_fee_mode = $8,
        travel_fee_per_km = $9
     WHERE id = $1`,
    [
      providerId,
      snapshot.base_address,
      snapshot.base_postal_code,
      snapshot.base_complement,
      snapshot.base_latitude,
      snapshot.base_longitude,
      snapshot.radius_km,
      snapshot.travel_fee_mode,
      snapshot.travel_fee_per_km,
    ],
  )
}

const button = (page, name) => page.getByRole('button', { name, exact: true })

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços' })
  const tabButton = page.getByRole('button', { name: 'Serviços', exact: true })
  await tab.or(tabButton).first().waitFor({ timeout: 20000 })
  if (await tab.count()) await tab.click()
  else await tabButton.click()
}

async function disabled(locator) {
  return locator.evaluate(element => element.getAttribute('aria-disabled') === 'true' || element.hasAttribute('disabled'))
}

async function waitEnabled(page) {
  const continueButton = button(page, 'Continuar')
  const started = Date.now()
  while (Date.now() - started < 25000) {
    if (!(await disabled(continueButton))) return continueButton
    await page.waitForTimeout(200)
  }
  throw new Error('Continuar permaneceu desabilitado')
}

// Abre a tela Local de atendimento a partir da aba Serviços (fluxo do groomer).
async function openLocation(page) {
  await openServices(page)
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor({ timeout: 20000 })
  await waitEnabled(page)
  await button(page, 'Continuar').click()
}

// Botões, chips e opções têm uma área tocável transparente por fora (D-03): mede a caixa visível.
async function boxOf(control) {
  return control.evaluate(el => {
    const nodes = [el, ...el.querySelectorAll('*')]
    const visual = nodes.find(node => {
      const cs = getComputedStyle(node)
      return cs.borderTopWidth !== '0px' || cs.backgroundColor !== 'rgba(0, 0, 0, 0)'
    }) ?? el
    const cs = getComputedStyle(visual)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, radius: cs.borderRadius, minHeight: cs.minHeight, height: `${Math.round(visual.getBoundingClientRect().height)}px` }
  })
}

async function textColorOf(locator, text) {
  return locator.getByText(text, { exact: true }).first().evaluate(el => getComputedStyle(el).color)
}

async function selectRadius(page, km) {
  if (await page.getByRole('radio', { name: `${km} km, selecionado`, exact: true }).count()) return
  await page.getByRole('radio', { name: `${km} km`, exact: true }).click()
}

async function fillLocation(page) {
  await page.getByRole('combobox', { name: 'Endereço-base' }).fill('Avenida Paulista, São Paulo')
  await page.getByRole('textbox', { name: 'CEP' }).pressSequentially('01310100')
}

async function runMainFlow(browser) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(page)
  await openLocation(page)
  await page.getByRole('combobox', { name: 'Endereço-base' }).waitFor({ timeout: 20000 })

  check('057 AC-01 passo 3 mostra "Passo 3 de 5 · Local"', await page.getByRole('progressbar', { name: 'Passo 3 de 5: Local' }).count() === 1)
  check('057 AC-01 tarefa em BandSheet com faixa surface.band', await page.getByTestId('service-location-band').evaluate(el => getComputedStyle(el).backgroundColor) === BAND)

  // Sugestões abertas: o texto de ajuda some para não ficar sob a lista.
  const HELPER = 'Digite para ver sugestões, use a sua localização ou informe o CEP'
  await page.getByText(HELPER, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {})
  const helperBefore = await page.getByText(HELPER, { exact: true }).count()
  check('AC-sugestões endereço salvo não abre a lista sozinho', await page.getByRole('option').count() === 0)
  check('AC-sugestões texto de ajuda visível com a lista fechada', helperBefore > 0, String(helperBefore))
  await page.route('**/providers/service-location/autocomplete**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: [
      { label: 'Borges, Matões, MA, Brasil', latitude: -5.5, longitude: -43.2 },
      { label: 'Borges, Condado, PB, Brasil', latitude: -7.2, longitude: -37.6 },
    ] }),
  }))
  await page.getByRole('combobox', { name: 'Endereço-base' }).fill('')
  await page.getByRole('combobox', { name: 'Endereço-base' }).pressSequentially('Borges De')
  await page.getByRole('option', { name: 'Borges, Matões, MA, Brasil' }).waitFor({ timeout: 10000 })
  check('AC-sugestões texto de ajuda oculto com a lista aberta', await page.getByText(HELPER, { exact: true }).count() === 0)
  await shot(page, 'endereco-base-sugestoes')
  await page.unroute('**/providers/service-location/autocomplete**')
  await page.getByRole('combobox', { name: 'Endereço-base' }).fill('')

  await fillLocation(page)
  check('057 AC-mascara CEP digitado vira 01310-100', await page.getByRole('textbox', { name: 'CEP' }).inputValue() === '01310-100')
  await page.locator(MAP_FRAME).waitFor({ timeout: 20000 })
  const frame = page.frameLocator(MAP_FRAME)
  await frame.locator('.mg-pin path').first().waitFor({ timeout: 20000 })

  // Raio (D-02): 3, 5, 8 e 10 km, seleção D-04.
  const radii = await Promise.all([3, 5, 8, 10].map(km => page.getByRole('radio', { name: new RegExp(`^${km} km`) }).count()))
  check('057 AC-03 raios 3, 5, 8 e 10 km', radii.every(count => count === 1), radii.join(','))
  await selectRadius(page, 5)
  const selectedChip = page.getByRole('radio', { name: '5 km, selecionado', exact: true })
  const selectedChipBox = await boxOf(selectedChip)
  check('057 AC-ui raio escolhido: fundo branco, borda 2 px text.primary', selectedChipBox.background === WHITE && selectedChipBox.borderWidth === '2px' && selectedChipBox.border === TEXT_PRIMARY, JSON.stringify(selectedChipBox))
  const unselectedChipBox = await boxOf(page.getByRole('radio', { name: '3 km', exact: true }))
  check('057 AC-ui raio não escolhido: borda 1 px border.subtle', unselectedChipBox.borderWidth === '1px' && unselectedChipBox.border === BORDER, JSON.stringify(unselectedChipBox))

  // Mapa: pino em action.primary, cobertura em link (tokens v1.1).
  await frame.locator('.mg-radius').first().waitFor({ timeout: 20000 })
  const pinFill = await frame.locator('.mg-pin path').first().getAttribute('fill')
  check('CMP-16 pino usa action.primary', (pinFill ?? '').toLowerCase() === '#c42d6f', pinFill ?? 'sem fill')
  const coverageStroke = await frame.locator('.mg-radius').first().getAttribute('stroke')
  check('CMP-16 cobertura do raio usa action.link', (coverageStroke ?? '').toLowerCase() === '#b01256', coverageStroke ?? 'sem stroke')

  // Taxa (plano 059): Sem taxa, Valor fixo e Por km; cada valor só na própria modalidade, com máscara.
  const fees = await Promise.all(['Sem taxa', 'Valor fixo', 'Por km'].map(label => page.getByRole('radio', { name: label, exact: true }).count()))
  const oldFees = await Promise.all(['Inclusa', 'Sob consulta'].map(label => page.getByRole('radio', { name: label, exact: true }).count()))
  check('059 AC-01 taxas Sem taxa, Valor fixo e Por km, sem Inclusa e Sob consulta', fees.every(count => count === 1) && oldFees.every(count => count === 0))
  check('057 AC-03 valor por km escondido antes de Por km', await page.getByRole('textbox', { name: 'Valor por km' }).count() === 0)
  await page.getByRole('radio', { name: 'Valor fixo', exact: true }).click()
  check('059 AC-01 Valor fixo pede o valor fixo, não o por km', await page.getByRole('textbox', { name: 'Valor fixo' }).count() === 1 && await page.getByRole('textbox', { name: 'Valor por km' }).count() === 0)
  await page.getByRole('radio', { name: 'Por km', exact: true }).click()
  const perKm = page.getByRole('textbox', { name: 'Valor por km' })
  await perKm.pressSequentially('350')
  check('057 AC-mascara valor por km vira R$ 3,50', await perKm.inputValue() === 'R$ 3,50', await perKm.inputValue())
  await perKm.fill('')
  await perKm.pressSequentially('20000000')
  const perKmError = page.getByText('Informe um valor maior que zero, até R$ 100.000,00.', { exact: true })
  check('057 AC-mascara valor acima do teto mostra erro no campo e bloqueia Continuar', await perKmError.isVisible() && await button(page, 'Continuar').isDisabled())
  await perKm.fill('')
  await perKm.pressSequentially('350')
  await shot(page, 'endereco-base-por-km')

  await page.getByRole('radio', { name: 'Sem taxa', exact: true }).click()
  check('057 AC-03 Sem taxa esconde o valor por km', await perKm.count() === 0)
  const continueButton = button(page, 'Continuar')
  await waitEnabled(page)
  const continueBox = await boxOf(continueButton)
  check('AC-02 Continuar usa action.primary com texto branco', continueBox.background === CTA_PINK && await textColorOf(continueButton, 'Continuar') === WHITE, JSON.stringify(continueBox))
  check('057 AC-01 StepFooter com voltar só com ícone', await button(page, 'Voltar ao passo anterior').count() === 1)
  await shot(page, 'endereco-base')

  await continueButton.click()
  const next = page.getByText('Passo 4 de 5 · Horários', { exact: true })
  await next.waitFor({ timeout: 25000 })
  check('R6 Continuar abre os horários (passo 4)', await next.isVisible())
  const saved = await pool.query('SELECT radius_km, travel_fee_mode, travel_fee_per_km, base_postal_code FROM providers WHERE id = $1', [providerId])
  check('057 AC-03 grava raio 5, taxa inclusa e CEP só com dígitos', Number(saved.rows[0].radius_km) === 5 && saved.rows[0].travel_fee_mode === 'included' && saved.rows[0].travel_fee_per_km === null && saved.rows[0].base_postal_code === '01310100', JSON.stringify(saved.rows[0]))
  await page.context().close()
}

async function runErrorFlow(browser) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(page, SERVICE_LOCATION, { fail: true })
  await loginProfessional(page)
  await openServices(page)
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor({ timeout: 20000 })
  await waitEnabled(page)
  await button(page, 'Continuar').click()
  await page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.').waitFor({ timeout: 15000 })
  check('AC-08 erro ao carregar o local mostra texto de recuperação', true)
  await shot(page, 'endereco-base-erro')

  // Carregando: nova tentativa com resposta atrasada mostra o estado de carregamento.
  await page.unroute(SERVICE_LOCATION)
  await gateRoute(page, SERVICE_LOCATION, { delayMs: 2500 })
  await button(page, 'Tentar novamente').click()
  await page.getByTestId('service-location-sheet').getByLabel('Carregando').waitFor({ timeout: 5000 })
  check('AC-08 carregamento do local mostra indicador', true)
  await shot(page, 'endereco-base-carregando')
  await page.unroute(SERVICE_LOCATION)
  await page.getByRole('combobox', { name: 'Endereço-base' }).waitFor({ timeout: 20000 })
  await page.context().close()
}

async function runMapFlows(browser) {
  // Carregando do mapa: o ponto existe, mas os tiles ainda não chegaram.
  const loading = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(loading, MAP_TILES, { delayMs: 6000 })
  await loginProfessional(loading)
  await openLocation(loading)
  await fillLocation(loading)
  const mapWait = await loading.getByRole('progressbar', { name: 'Localizando no mapa', exact: true })
  await mapWait.waitFor({ timeout: 5000 }).catch(() => {})
  // O indicador "Localizando no mapa" fica abaixo da dobra (após CEP e complemento): rola até ele antes de capturar.
  if (await mapWait.count() > 0) await mapWait.first().scrollIntoViewIfNeeded()
  check('AC-08 mapa carregando mostra indicador com texto', await mapWait.count() > 0 && await mapWait.first().isVisible())
  await shot(loading, 'endereco-base-mapa-carregando')
  await loading.context().close()

  // Erro do mapa: o ponto permanece e o texto explica a falha; o CTA segue disponível.
  const failing = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(failing, MAP_TILES, { fail: true })
  await loginProfessional(failing)
  await openLocation(failing)
  await fillLocation(failing)
  await selectRadius(failing, 5)
  await failing.getByRole('radio', { name: 'Sem taxa', exact: true }).click()
  const unavailable = failing.getByLabel('Mapa indisponível')
  await unavailable.waitFor({ timeout: 20000 })
  check('AC-08 erro do mapa explica com texto e mantém o ponto', await failing.getByText('O mapa não carregou. O ponto continua no endereço escolhido.', { exact: true }).count() > 0)
  check('AC-08 erro do mapa não bloqueia Continuar', await button(failing, 'Continuar').isEnabled())
  await shot(failing, 'endereco-base-mapa-erro')
  await failing.context().close()
}

async function runEmptyFlow(browser) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.route(SERVICE_LOCATION, route => {
    if (route.request().method() !== 'GET') return route.continue()
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          address: null,
          postal_code: null,
          complement: null,
          latitude: null,
          longitude: null,
          label: null,
          radius_km: null,
          travel_fee_mode: null,
          travel_fee_per_km: null,
        },
      }),
    })
  })
  await loginProfessional(page)
  await openLocation(page)
  const empty = page.getByLabel('Mapa sem ponto')
  await empty.waitFor({ timeout: 15000 })
  const emptyText = await page.getByLabel('Mapa sem ponto').innerText().catch(e => String(e))
  check('AC-08 vazio do mapa explica o próximo passo com texto', await page.getByText('Informe um endereço e um CEP localizáveis para ver o ponto e o círculo.', { exact: true }).count() > 0, emptyText.slice(0, 200))
  const continueBox = await boxOf(button(page, 'Continuar'))
  const continueText = await textColorOf(button(page, 'Continuar'), 'Continuar')
  check('AC-08 Continuar desabilitado no vazio usa superfície e texto de desabilitado', continueBox.background === DISABLED_SURFACE && continueText === DISABLED_TEXT, `${JSON.stringify(continueBox)} ${continueText}`)
  await shot(page, 'endereco-base-vazio')
  await page.context().close()
}

let browser
try {
  await capture()
  browser = await launchBrowser()
  await runMainFlow(browser)
  await runErrorFlow(browser)
  await runMapFlows(browser)
  await runEmptyFlow(browser)
} catch (error) {
  run.fail(error)
} finally {
  await restore().catch(error => run.fail(error))
  await pool.end().catch(() => {})
  await run.finish(browser)
}
