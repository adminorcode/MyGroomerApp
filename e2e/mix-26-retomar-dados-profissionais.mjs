import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { evidenceFile, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const providerId = '10000000-0000-4000-8000-000000000003'
// Plano 057: o groomer do seed já configurou. Sem dia ligado, a aba Serviços volta aos passos e o passo 2 leva ao passo 1.
const weekdayRows = (await pool.query('SELECT weekday, start_minute, end_minute, break_start_minute, break_end_minute FROM provider_weekdays WHERE provider_id = $1', [providerId])).rows
await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
async function restoreWeekdays() {
  await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
  for (const day of weekdayRows) {
    await pool.query(
      'INSERT INTO provider_weekdays (provider_id, weekday, start_minute, end_minute, break_start_minute, break_end_minute) VALUES ($1, $2, $3, $4, $5, $6)',
      [providerId, day.weekday, day.start_minute, day.end_minute, day.break_start_minute, day.break_end_minute],
    )
  }
}

const plan = process.env.E2E_EVIDENCE_PLAN || '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-26-retomar-dados-profissionais.mjs',
  evidence: evidenceFile(plan, 'mix-26-retomar-dados-profissionais.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/b-mix26-${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByRole('textbox', { name, exact: true })
// Plano 057 (v1.1): tokens em vigor. O formulário do passo 1 é do plano 055.
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const LINK = 'rgb(176, 18, 86)' // action.link (contorno e texto da ação secundária)
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary
const CANVAS = 'rgb(247, 243, 241)' // surface.canvas
const WHITE = 'rgb(255, 255, 255)'

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}

// Telas empilhadas permanecem no DOM: usa o primeiro elemento visível.
async function visible(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    if (await locator.nth(index).isVisible()) return locator.nth(index)
  }
  return locator.first()
}

// Botões têm uma área tocável transparente por fora (D-03): mede a caixa visível.
async function boxOf(control) {
  return control.evaluate(el => {
    const nodes = [el, ...el.querySelectorAll('*')]
    const visual = nodes.find(node => {
      const cs = getComputedStyle(node)
      return cs.borderTopWidth !== '0px' || cs.backgroundColor !== 'rgba(0, 0, 0, 0)'
    }) ?? el
    const cs = getComputedStyle(visual)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, radius: cs.borderRadius, height: Math.round(visual.getBoundingClientRect().height) }
  })
}

async function styleOf(locator, label) {
  return (await visible(locator.getByText(label, { exact: true }))).evaluate(el => ({
    color: getComputedStyle(el).color,
    fontSize: getComputedStyle(el).fontSize,
    fontWeight: getComputedStyle(el).fontWeight,
  }))
}

// Abre a retomada pelo cardápio de serviços: Serviços → Voltar (ServiceMenu → ProfessionalRegistration).
async function openRetomada(page) {
  await loginProfessional(page)
  const tab = page.getByRole('tab', { name: 'Serviços', exact: true }).or(page.getByRole('button', { name: 'Serviços', exact: true }))
  await tab.first().click()
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).filter({ visible: true }).waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Voltar ao passo anterior' }).filter({ visible: true }).click()
  await (await visible(page.getByText('Cadastro profissional', { exact: true }))).waitFor({ timeout: 20000 })
}

let browser
try {
  browser = await launchBrowser()

  // --- Estado carregado (tela 26) ---
  const page = await openPage(browser)
  await openRetomada(page)
  await page.getByRole('checkbox').first().waitFor({ timeout: 20000 })
  const title = await visible(page.getByText('Cadastro profissional', { exact: true }))
  const titleColor = (await title.evaluate(el => getComputedStyle(el).color))
  check('057 AC-ui título da retomada em text.primary', titleColor === TEXT_PRIMARY, titleColor)
  check('057 AC-ui título mantém contraste 4,5:1 sobre surface.canvas', ratio(titleColor, CANVAS) >= 4.5, `${ratio(titleColor, CANVAS).toFixed(2)}:1`)
  check('CMP-05 Voltar visível na retomada', await (await visible(button(page, 'Voltar'))).isVisible())

  // 055/057: a retomada mostra o mesmo StepProgress "Passo 1 de 5 · Cadastro" dos passos 2 a 5.
  const stepper = page.getByRole('progressbar', { name: 'Passo 1 de 5: Cadastro' })
  check('CMP-19 retomada com StepProgress Passo 1 de 5 · Cadastro', await stepper.count() === 1 && await page.getByText('Passo 1 de 5 · Cadastro', { exact: true }).first().isVisible())

  const illustration = (await visible(page.getByTestId('artwork-professional'))).locator('xpath=..')
  check('CMP-01 ilustração da retomada visível', await illustration.isVisible())

  // Ícone IdCard da linha do campo CPF / CNPJ: sobe pelo DOM até o bloco da linha (FieldRow) que contém o SVG.
  // XPath com "svg" não casa no DOM HTML, por isso não usa ancestor::div[.//svg].
  const identityStroke = await field(page, 'CPF / CNPJ').evaluate(input => {
    let node = input.parentElement
    while (node && !node.querySelector('svg')) node = node.parentElement
    const svg = node?.querySelector('svg')
    return svg ? getComputedStyle(svg).stroke : null
  })
  check('057 AC-ui ícone de identidade da retomada em text.primary', identityStroke === TEXT_PRIMARY, String(identityStroke))

  const continuar = button(page, 'Continuar')
  const continuarBox = await boxOf(continuar)
  const continuarText = await styleOf(continuar, 'Continuar')
  check('AC-02 CTA Continuar usa action.primary com texto branco', continuarBox.background === CTA_PINK && continuarText.color === WHITE, `${continuarBox.background} ${continuarText.color}`)
  check('057 AC-ui CTA Continuar com altura mínima 44 e raio md ou lg', continuarBox.height >= 44 && ['10px', '12px'].includes(continuarBox.radius), `${continuarBox.height} ${continuarBox.radius}`)

  const salvar = button(page, 'Salvar e sair')
  const salvarBox = await boxOf(salvar)
  const salvarText = await styleOf(salvar, 'Salvar e sair')
  check('057 AC-ui ação secundária Salvar e sair com contorno e texto action.link', salvarBox.border === LINK && salvarText.color === LINK && salvarBox.background === WHITE, JSON.stringify(salvarBox))

  const anexar = button(page, 'Selecionar arquivos')
  const anexarBox = await boxOf(anexar)
  check('057 AC-ui Selecionar arquivos é ação secundária com contorno action.link', anexarBox.border === LINK && anexarBox.background === WHITE, JSON.stringify(anexarBox))
  await shot(page, '26-retomada-dados')

  // --- Carregando: dados do profissional em busca (tela 26) ---
  const slow = await openPage(browser)
  await gateRoute(slow, '**/providers/registration', { delayMs: 3000 })
  await openRetomada(slow)
  check('AC-08 carregamento mantém título e Voltar', await (await visible(slow.getByText('Cadastro profissional', { exact: true }))).isVisible() && await (await visible(button(slow, 'Voltar'))).isVisible())
  check('AC-08 carregamento exibe indicador acessível', await (await visible(slow.getByLabel('Carregando', { exact: true }))).isVisible())
  check('AC-08 Salvar e sair desabilitado enquanto carrega', await (await visible(button(slow, 'Salvar e sair'))).isDisabled())
  await shot(slow, '26-retomada-carregando')

  // --- Erro: dados do profissional indisponíveis (tela 26) ---
  const failing = await openPage(browser)
  await gateRoute(failing, '**/providers/registration', { fail: true })
  await openRetomada(failing)
  const errorTitle = await visible(failing.getByText('Algo deu errado', { exact: true }))
  await errorTitle.waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 erro da retomada aparece com texto', await errorTitle.isVisible())
  const retry = await visible(button(failing, 'Tentar novamente'))
  check('AC-08 erro mantém a ação Tentar novamente', await retry.isVisible())
  const retryBox = await boxOf(retry)
  check('057 AC-ui Tentar novamente é ação secundária com contorno action.link', retryBox.border === LINK && retryBox.background === WHITE, JSON.stringify(retryBox))
  check('AC-08 Continuar desabilitado no erro', await (await visible(button(failing, 'Continuar'))).isDisabled())
  check('CMP-05 título permanece no erro', await (await visible(failing.getByText('Cadastro profissional', { exact: true }))).isVisible())
  await shot(failing, '26-retomada-erro')
} catch (error) {
  run.fail(error)
} finally {
  await restoreWeekdays().catch(error => run.fail(error))
  await pool.end()
  await run.finish(browser)
}
