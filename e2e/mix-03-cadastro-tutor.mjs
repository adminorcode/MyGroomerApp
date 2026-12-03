import { evidenceFile, gateRoute, launchBrowser, openPage, openRegistrationWelcome, saveScreenshot, startRun } from './harness.mjs'

const plan = '055-telas-acesso-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-03-cadastro-tutor.mjs',
  evidence: evidenceFile(plan, 'mix-03-cadastro-tutor.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `specs/mix-03/${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByRole('textbox', { name, exact: true })
const CONSENT = 'Aceito os termos e a política de privacidade'
const CONSENT_ERROR = 'Aceite os termos e a política de privacidade' // mensagem do validador (tutorRegisterSchema)
// v1.1 (planos 053 e 055).
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const TEXT_PINK = 'rgb(176, 18, 86)' // action.link
const BAND = 'rgb(251, 241, 236)' // surface.band (faixa clara do BandSheet)
const CANVAS = 'rgb(255, 255, 255)' // folha branca do BandSheet (fundo dos campos e do texto)
const INK = 'rgb(73, 47, 53)' // text.primary
const BORDER_CONTROL = 'rgb(143, 133, 130)' // border.control (caixa do consentimento sem marcação)
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const WHITE = 'rgb(255, 255, 255)'
const PASSWORD = 'LocalTest#2026'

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
    const face = el.tagName === 'INPUT' ? el : (el.firstElementChild ?? el)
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

async function openTutorForm(browser) {
  const page = await openPage(browser)
  await openRegistrationWelcome(page)
  await button(page, 'Sou tutor').click()
  await (await visible(button(page, 'Criar conta'))).waitFor({ timeout: 20000 })
  return page
}

async function fillTutor(page, email) {
  await field(page, 'Nome completo').fill('Tutor Cadastro Visual')
  await field(page, 'E-mail').fill(email)
  await field(page, 'Telefone').fill('+5511987654321')
  await field(page, 'Senha').fill(PASSWORD)
  await page.getByRole('checkbox', { name: CONSENT }).click()
}

let browser
try {
  browser = await launchBrowser()

  // --- Estado inicial (tela 03) ---
  const page = await openTutorForm(browser)
  const cta = await visible(button(page, 'Criar conta'))
  const ctaBox = await boxOf(cta)
  const ctaText = await styleOf(cta, 'Criar conta')
  check('AC-02 CTA Criar conta usa action.primary (Rosa)', ctaBox.background === CTA_PINK, JSON.stringify(ctaBox))
  check('AC-02 texto do CTA usa onAction.primary (branco)', ctaText.color === WHITE, ctaText.color)
  check('CMP-03 CTA primário tem sombra tingida', ctaBox.shadow !== 'none', ctaBox.shadow)
  check('AC-02 (055) Criar conta lg 48 com raio 12', ctaBox.height === '48px' && ctaBox.radius === '12px', `${ctaBox.height} ${ctaBox.radius}`)
  const title = await visible(page.getByRole('heading', { name: 'Criar minha conta', exact: true }))
  const band = await title.evaluate(el => {
    let node = el
    while (node && ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(node).backgroundColor)) node = node.parentElement
    return { bg: node ? getComputedStyle(node).backgroundColor : 'nenhum', color: getComputedStyle(el).color }
  })
  check('FE-03 (055) faixa clara surface.band com título em text.primary', band.bg === BAND && band.color === INK, JSON.stringify(band))
  check('FE-03 (055) subtítulo do canvas', await (await visible(page.getByText('Cuidado para o seu pet, sem sair de casa.', { exact: true }))).isVisible())
  const name = field(page, 'Nome completo')
  const nameBox = await boxOf(name)
  check('AC-02 (055) campo md 44 com raio 10 sobre a folha branca', nameBox.radius === '10px' && nameBox.height === '44px' && nameBox.background === CANVAS, JSON.stringify(nameBox))
  check('R5 rótulo persistente visível antes do preenchimento', await visible(page.getByText('Nome completo', { exact: true })).then(item => item.isVisible()))
  const consent = page.getByRole('checkbox', { name: CONSENT })
  const consentBox = await consent.locator(':scope > div').first().evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopColor }))
  check('R1 caixa de consentimento sem marcação usa border.control', consentBox.bg === 'rgb(255, 255, 255)' && consentBox.border === BORDER_CONTROL, JSON.stringify(consentBox))
  check('AC-02 consentimento começa desmarcado', (await consent.getAttribute('aria-checked')) === 'false')
  const loginLink = await visible(page.getByText('Já tem uma conta? Entrar', { exact: true }))
  const loginColor = await loginLink.evaluate(el => getComputedStyle(el).color)
  check('AC-02 (055) link Já tem uma conta usa action.link', loginColor === TEXT_PINK && ratio(TEXT_PINK, CANVAS) >= 4.5, loginColor)
  await shot(page, 'cadastro-tutor-inicial')

  // --- Validação (campos vazios) ---
  await cta.click()
  await (await visible(page.getByText('O nome é obrigatório', { exact: true }))).waitFor({ timeout: 10000 }).catch(() => {})
  const errorStyle = await styleOf(page, 'O nome é obrigatório')
  check('AC-08 erro de campo aparece com texto e cor de erro', errorStyle.color === ERROR, errorStyle.color)
  check('AC-04 erro de campo mantém contraste 4,5:1 sobre a folha', ratio(errorStyle.color, CANVAS) >= 4.5, `${ratio(errorStyle.color, CANVAS).toFixed(2)}:1`)
  // O erro do consentimento usa o texto do validador ("Aceite…"), diferente do rótulo do checkbox ("Aceito…").
  // Espera o erro ficar dentro da janela (a tela rola até a caixa ao falhar no consentimento).
  await page.waitForFunction(text => {
    const el = [...document.querySelectorAll('div, span')].find(node => node.children.length === 0 && node.textContent.trim() === text)
    if (!el) return false
    const rect = el.getBoundingClientRect()
    return rect.top >= 0 && rect.bottom <= window.innerHeight
  }, CONSENT_ERROR, { timeout: 8000 }).catch(() => {})
  const consentError = await page.evaluate(text => {
    const el = [...document.querySelectorAll('div, span')].find(node => node.children.length === 0 && node.textContent.trim() === text)
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return { color: getComputedStyle(el).color, top: Math.round(rect.top), bottom: Math.round(rect.bottom), viewport: window.innerHeight }
  }, CONSENT_ERROR)
  check('AC-08 consentimento não aceito mostra erro com texto', consentError?.color === ERROR, JSON.stringify(consentError))
  check('AC-08 erro do consentimento visível na área de leitura', Boolean(consentError) && consentError.top >= 0 && consentError.bottom <= consentError.viewport, JSON.stringify(consentError))
  await shot(page, 'cadastro-tutor-validacao')

  // --- AC-mascara (055): telefone mascarado ao digitar e recusa de número incompleto ---
  await field(page, 'Telefone').pressSequentially('1198765', { delay: 10 })
  check('AC-mascara telefone mascarado durante a digitação', await field(page, 'Telefone').inputValue() === '(11) 9876-5', await field(page, 'Telefone').inputValue())
  await cta.click()
  await (await visible(page.getByText('Informe um telefone brasileiro válido com DDD.', { exact: true }))).waitFor({ timeout: 10000 }).catch(() => {})
  check('AC-mascara telefone incompleto é recusado', await (await visible(page.getByText('Informe um telefone brasileiro válido com DDD.', { exact: true }))).isVisible().catch(() => false))
  await field(page, 'Telefone').fill('')
  await field(page, 'Telefone').pressSequentially('11987654321', { delay: 10 })
  check('AC-mascara celular completo com máscara', await field(page, 'Telefone').inputValue() === '(11) 98765-4321')
  await field(page, 'Telefone').press('Home')
  await field(page, 'Telefone').fill('(11) 98765-4321')
  check('AC-mascara colar telefone mascarado não duplica pontuação', await field(page, 'Telefone').inputValue() === '(11) 98765-4321')

  // --- Preenchimento, senha visível e consentimento marcado ---
  await fillTutor(page, `tutor.cadastro.${Date.now()}@email.com`)
  check('R5 rótulo persistente segue visível com valor preenchido', await (await visible(page.getByText('Nome completo', { exact: true }))).isVisible())
  check('AC-08 senha começa oculta', (await field(page, 'Senha').evaluate(el => el.type)) === 'password')
  await button(page, 'Mostrar senha').click()
  check('AC-08 botão Mostrar senha revela a senha com texto', (await field(page, 'Senha').evaluate(el => el.type)) === 'text' && await button(page, 'Ocultar senha').isVisible())
  await button(page, 'Ocultar senha').click()
  await consent.waitFor()
  check('AC-08 consentimento marcado anuncia o estado', (await consent.getAttribute('aria-checked')) === 'true')
  const checkedBox = await consent.locator(':scope > div').first().evaluate(el => getComputedStyle(el).backgroundColor)
  check('R1 caixa marcada do consentimento usa text.primary (v1.1)', checkedBox === INK, checkedBox)
  await shot(page, 'cadastro-tutor-preenchido')

  // --- Erro recuperável de rede ---
  const failing = await openTutorForm(browser)
  await gateRoute(failing, '**/auth/register', { fail: true })
  await fillTutor(failing, `tutor.falha.${Date.now()}@email.com`)
  await (await visible(button(failing, 'Criar conta'))).click()
  const alert = failing.getByRole('alert')
  await alert.first().waitFor({ timeout: 15000 }).catch(() => {})
  const alertText = await alert.count() ? (await alert.first().innerText()).trim() : ''
  check('AC-08 erro de cadastro aparece como alerta com texto', alertText.length > 0, alertText)
  const alertBox = await alert.count() ? await alert.first().boundingBox() : null
  const ctaAfterError = await (await visible(button(failing, 'Criar conta'))).boundingBox()
  check('AC-08 erro de cadastro fica acima do CTA, na área de leitura', Boolean(alertBox && ctaAfterError && alertBox.y < ctaAfterError.y), JSON.stringify({ alert: alertBox, cta: ctaAfterError }))
  check('AC-08 erro de rede usa linguagem para o tutor', alertText.includes('Verifique sua internet'))
  check('AC-08 CTA volta a ficar disponível após o erro', await (await visible(button(failing, 'Criar conta'))).isEnabled())
  check('AC-08 campos preservados após o erro', await field(failing, 'Nome completo').inputValue() === 'Tutor Cadastro Visual')
  await shot(failing, 'cadastro-tutor-erro')

  // --- Carregando: CTA ocupado e bloqueado, link sem caixa cinza ---
  const slow = await openTutorForm(browser)
  await gateRoute(slow, '**/auth/register', { delayMs: 2500 })
  await fillTutor(slow, `tutor.lento.${Date.now()}@email.com`)
  await (await visible(button(slow, 'Criar conta'))).click()
  const busy = button(slow, 'Criar conta')
  await slow.waitForTimeout(400)
  check('AC-08 CTA sinaliza carregamento com aria-busy', (await busy.getAttribute('aria-busy')) === 'true')
  check('AC-08 CTA bloqueado enquanto carrega', await busy.isDisabled())
  check('AC-08 Mostrar senha bloqueado enquanto carrega', await button(slow, 'Mostrar senha').isDisabled())
  const lockedLink = await visible(slow.getByRole('button', { name: 'Já tem uma conta? Entrar', exact: true }))
  const lockedBox = await lockedLink.evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopWidth }))
  check('AC-08 link desabilitado no carregamento segue sem caixa cinza', lockedBox.bg === 'rgba(0, 0, 0, 0)' && lockedBox.border === '0px', JSON.stringify(lockedBox))
  await shot(slow, 'cadastro-tutor-carregando')

  // --- Sucesso: cadastro válido sai para o login ---
  await (await visible(button(page, 'Criar conta'))).click()
  const reached = await (await visible(button(page, 'Entrar'))).waitFor({ timeout: 30000 }).then(() => true).catch(() => false)
  check('AC-08 cadastro válido chega à próxima etapa (login)', reached)
  await shot(page, 'cadastro-tutor-sucesso')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
