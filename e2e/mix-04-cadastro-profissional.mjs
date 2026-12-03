import { evidenceFile, gateRoute, launchBrowser, openPage, openRegistrationWelcome, saveScreenshot, startRun } from './harness.mjs'

const plan = '055-telas-acesso-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-04-cadastro-profissional.mjs',
  evidence: evidenceFile(plan, 'mix-04-cadastro-profissional.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `specs/mix-04/${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByRole('textbox', { name, exact: true })
// v1.1 (planos 053 e 055).
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const TEXT_PINK = 'rgb(176, 18, 86)' // action.link
const BAND = 'rgb(251, 241, 236)' // surface.band
const CANVAS = 'rgb(255, 255, 255)' // folha branca do BandSheet
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const WHITE = 'rgb(255, 255, 255)'
const INK = 'rgb(73, 47, 53)' // text.primary (seleção D-04)
const SUBTLE = 'rgb(230, 222, 218)' // border.subtle (trilho do progresso)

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

// Em botões, mede a caixa visível (primeiro filho do alvo de toque, D-03); em campos, o próprio input.
async function boxOf(control) {
  return control.evaluate(el => {
    const face = el.tagName === 'INPUT' || el.getAttribute('role') === 'checkbox' ? el : (el.firstElementChild ?? el)
    const cs = getComputedStyle(face)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius, height: `${Math.round(face.getBoundingClientRect().height)}px` }
  })
}

async function styleOf(locator, label) {
  return (await visible(locator.getByText(label, { exact: true }))).evaluate(el => ({
    color: getComputedStyle(el).color,
    fontSize: getComputedStyle(el).fontSize,
    fontWeight: getComputedStyle(el).fontWeight,
  }))
}

async function openProfessionalForm(browser, { onTypes } = {}) {
  const page = await openPage(browser)
  if (onTypes) await gateRoute(page, '**/professional-types/public', onTypes)
  await openRegistrationWelcome(page)
  await button(page, 'Sou profissional').click()
  await (await visible(page.getByText('Passo 1 de 5 · Cadastro', { exact: true }))).waitFor({ timeout: 20000 })
  return page
}

let browser
try {
  browser = await launchBrowser()

  // --- Estado inicial (tela 04) ---
  const page = await openProfessionalForm(browser)
  await page.getByRole('checkbox').first().waitFor({ timeout: 20000 })
  const name = field(page, 'Nome completo')
  const nameBox = await boxOf(name)
  check('AC-02 (055) campo md 44 com raio 10', nameBox.radius === '10px' && nameBox.height === '44px', `${nameBox.radius} ${nameBox.height}`)
  check('R5 rótulo persistente Nome completo visível', await (await visible(page.getByText('Nome completo *', { exact: true }))).isVisible())

  // FE-04 (055): StepProgress "Passo 1 de 5 · Cadastro", rosa só no segmento atual.
  check('FE-04 Passo 1 de 5 · Cadastro com o próximo passo', await (await visible(page.getByText('Passo 1 de 5 · Cadastro', { exact: true }))).isVisible() && await (await visible(page.getByText('Serviços a seguir', { exact: true }))).isVisible())
  const stepper = await visible(page.getByRole('progressbar', { name: 'Passo 1 de 5: Cadastro' }))
  check('FE-04 progresso com valor acessível', (await stepper.getAttribute('aria-valuenow')) === '1' && (await stepper.getAttribute('aria-valuemax')) === '5')
  const currentStep = await (await visible(page.getByTestId('professional-register-progress-segment-1'))).evaluate(el => getComputedStyle(el).backgroundColor)
  const nextStep = await (await visible(page.getByTestId('professional-register-progress-segment-2'))).evaluate(el => getComputedStyle(el).backgroundColor)
  check('CMP-19 passo atual em action.primary', currentStep === CTA_PINK, currentStep)
  check('CMP-19 passo pendente no trilho border.subtle', nextStep === SUBTLE, nextStep)
  const title = await visible(page.getByRole('heading', { name: 'Vamos conhecer você', exact: true }))
  const band = await title.evaluate(el => {
    let node = el
    while (node && ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(node).backgroundColor)) node = node.parentElement
    return node ? getComputedStyle(node).backgroundColor : 'nenhum'
  })
  check('AC-01 (055) cadastro profissional em BandSheet (faixa surface.band)', band === BAND, band)

  const continuar = button(page, 'Continuar')
  check('AC-08 Continuar desabilitado sem tipo de atuação, com texto de orientação', await continuar.isDisabled() && await page.getByText('Selecione pelo menos um tipo de atuação para continuar.', { exact: true }).isVisible())
  const salvar = page.getByRole('link', { name: 'Salvar e terminar depois', exact: true })
  const salvarText = await styleOf(salvar, 'Salvar e terminar depois')
  check('AC-04 Salvar e terminar depois é link em action.link', salvarText.color === TEXT_PINK, salvarText.color)
  check('FE-04 rodapé sem voltar: só Continuar e o link', await page.getByTestId('professional-register-footer-back').count() === 0)
  await shot(page, 'cadastro-profissional-inicial')

  const anexar = button(page, 'Selecionar arquivos')
  const anexarBox = await boxOf(anexar)
  check('R1 Selecionar arquivos em contorno action.link', anexarBox.border === TEXT_PINK && anexarBox.background === WHITE, JSON.stringify(anexarBox))

  // --- Selecionar tipo de atuação: CTA rosa habilitado ---
  await page.getByRole('checkbox').first().click()
  await continuar.waitFor()
  const continuarBox = await boxOf(continuar)
  const continuarText = await styleOf(continuar, 'Continuar')
  check('AC-02 CTA Continuar usa action.primary com texto branco', continuarBox.background === CTA_PINK && continuarText.color === WHITE, `${continuarBox.background} ${continuarText.color}`)
  check('AC-02 (055) Continuar lg 48 com raio 12', continuarBox.height === '48px' && continuarBox.radius === '12px', `${continuarBox.height} ${continuarBox.radius}`)
  check('AC-04 texto branco do CTA com contraste 4,5:1 ou mais', ratio(continuarText.color, continuarBox.background) >= 4.5)
  check('AC-02 tipo selecionado anuncia o estado', await page.getByRole('checkbox').first().getAttribute('aria-checked') === 'true')
  const chosen = await boxOf(page.getByRole('checkbox').first())
  check('AC-02 (055) seleção pela D-04: branco, borda 2 px text.primary, sem rosa claro', chosen.background === WHITE && chosen.border === INK && chosen.borderWidth === '2px', JSON.stringify(chosen))
  const chosenWeight = await page.getByRole('checkbox').first().locator('[data-testid$="-label"]').evaluate(el => getComputedStyle(el).fontFamily)
  check('AC-02 (055) texto da opção escolhida em 800', /ExtraBold|800/.test(chosenWeight), chosenWeight)
  await shot(page, 'cadastro-profissional-preenchido')

  // --- Validação: campos obrigatórios vazios ---
  await continuar.click()
  await (await visible(page.getByText('Informe seu nome completo (até 150 caracteres).', { exact: true }))).waitFor({ timeout: 10000 }).catch(() => {})
  const nameError = await styleOf(page, 'Informe seu nome completo (até 150 caracteres).')
  check('AC-08 erro de campo aparece com texto e cor de erro', nameError.color === ERROR, nameError.color)
  check('AC-04 erro de campo mantém contraste 4,5:1 sobre a folha', ratio(nameError.color, CANVAS) >= 4.5, `${ratio(nameError.color, CANVAS).toFixed(2)}:1`)
  await shot(page, 'cadastro-profissional-validacao')

  // --- AC-04 (055): Salvar e terminar depois grava o rascunho (modo draft) e sai ---
  await field(page, 'Nome completo').fill('Rascunho Passo Um')
  await salvar.click()
  await button(page, 'Sou profissional').waitFor({ timeout: 20000 })
  check('AC-04 Salvar e terminar depois sai para as boas-vindas', await button(page, 'Sou tutor').isVisible())
  await button(page, 'Sou profissional').click()
  await field(page, 'Nome completo').waitFor()
  await page.waitForFunction(() => document.querySelector('input[aria-label="Nome completo"]')?.value === 'Rascunho Passo Um', null, { timeout: 15000 }).catch(() => {})
  check('AC-04 rascunho recuperado com o nome digitado', await field(page, 'Nome completo').inputValue() === 'Rascunho Passo Um')
  check('AC-04 aviso de rascunho recuperado', await (await visible(page.getByText('Rascunho recuperado. Continue de onde parou.', { exact: true }))).isVisible())

  // --- Erro: catálogo de tipos indisponível ---
  const failing = await openProfessionalForm(browser, { onTypes: { fail: true } })
  const typesAlert = failing.getByRole('alert').filter({ hasText: 'Não foi possível carregar os tipos de atuação.' })
  await typesAlert.first().waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 erro dos tipos aparece como alerta com texto', await typesAlert.count() > 0)
  const retry = await visible(button(failing, 'Tentar novamente'))
  check('AC-08 erro dos tipos mantém a ação Tentar novamente', await retry.isVisible())
  const retryText = await styleOf(button(failing, 'Tentar novamente'), 'Tentar novamente')
  check('R1 Tentar novamente em action.link', retryText.color === TEXT_PINK, retryText.color)
  check('AC-08 Continuar segue desabilitado sem tipos carregados', await button(failing, 'Continuar').isDisabled())
  await shot(failing, 'cadastro-profissional-erro')

  // --- Carregando: tipos de atuação em carregamento ---
  const slow = await openProfessionalForm(browser, { onTypes: { delayMs: 3000 } })
  const loading = slow.getByLabel('Carregando tipos de atuação')
  check('AC-08 carregamento dos tipos aparece com texto', await (await visible(slow.getByText('Carregando tipos de atuação…', { exact: true }))).isVisible().catch(() => false))
  check('AC-08 carregamento dos tipos tem indicador acessível', await loading.count() > 0)
  check('AC-08 Continuar desabilitado durante o carregamento', await button(slow, 'Continuar').isDisabled())
  await shot(slow, 'cadastro-profissional-carregando')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
