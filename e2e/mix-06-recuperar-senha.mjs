import { APP_NAME, evidenceFile, fixtures, gateRoute, launchBrowser, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = '055-telas-acesso-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-06-recuperar-senha.mjs',
  evidence: evidenceFile(plan, 'mix-06-recuperar-senha.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `specs/mix-06/${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByRole('textbox', { name, exact: true })
// Telas empilhadas permanecem no DOM com aria-hidden: textos só valem fora dessas áreas.
const onScreen = page => page.locator(':not([aria-hidden="true"]):not([aria-hidden="true"] *)')
// v1.1 (planos 053 e 055).
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const TEXT_PINK = 'rgb(176, 18, 86)' // action.link
const WHITE = 'rgb(255, 255, 255)' // onAction.primary
const BAND = 'rgb(251, 241, 236)' // surface.band (faixa do BandSheet)
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const SUCCESS = 'rgb(42, 88, 23)' // feedback.success
const SENT_MESSAGE = 'Enviamos o caminho para criar uma senha nova no seu e-mail.'

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}

// Em botões, mede a caixa visível (primeiro filho do alvo de toque, D-03); em campos, o próprio input.
async function boxOf(locator) {
  return locator.evaluate(el => {
    const face = el.tagName === 'INPUT' ? el : (el.firstElementChild ?? el)
    const cs = getComputedStyle(face)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius, height: `${Math.round(face.getBoundingClientRect().height)}px` }
  })
}
// Cor do texto do aviso (AuthNotice): o texto fica num filho do contêiner com role=alert.
const alertColor = alert => alert.evaluate(el => getComputedStyle(el.querySelector('[dir="auto"]') ?? el).color)

async function textOf(locator, label) {
  return locator.getByText(label, { exact: true }).evaluate(el => {
    const cs = getComputedStyle(el)
    return { color: cs.color, fontSize: cs.fontSize, fontWeight: cs.fontWeight }
  })
}

// Cor da superfície que pinta o elemento (sobe na árvore até achar fundo não transparente).
async function paintOf(locator) {
  return locator.evaluate(el => {
    let node = el
    while (node && ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(node).backgroundColor)) node = node.parentElement
    return node ? getComputedStyle(node).backgroundColor : 'nenhuma'
  })
}

// O logotipo visível é o que tem caixa renderizada na tela atual.
async function visibleBrand(page) {
  const all = page.getByText(APP_NAME, { exact: true }).and(onScreen(page))
  const count = await all.count()
  for (let index = 0; index < count; index += 1) {
    const item = all.nth(index)
    if (await item.isVisible()) {
      return item.evaluate(el => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight, family: getComputedStyle(el).fontFamily }))
    }
  }
  return { size: 'não encontrado', weight: '', family: '' }
}

async function openForgot(page) {
  await openLogin(page)
  await button(page, 'Esqueci minha senha').click()
  await button(page, 'Enviar link').waitFor()
}

let browser
try {
  browser = await launchBrowser()

  // --- Recuperação de senha: estado padrão e validação (tela 06) ---
  const page = await openPage(browser)
  await openForgot(page)
  const title = page.getByRole('heading', { name: 'Esqueci minha senha', exact: true })
  check('AC-01 título da recuperação usa cabeçalho de tela', await title.isVisible())
  check('FE-06 (055) subtítulo do canvas', await onScreen(page).getByText('Acontece. A gente te ajuda.', { exact: true }).isVisible())
  check('FE-06 (055) tarefa em BandSheet: faixa surface.band', await paintOf(title) === BAND)


  const send = button(page, 'Enviar link')
  const sendBox = await boxOf(send)
  const sendText = await textOf(send, 'Enviar link')
  check('AC-02 CTA Enviar usa action.primary', sendBox.background === CTA_PINK, JSON.stringify(sendBox))
  check('AC-02 texto do CTA usa onAction.primary (branco)', sendText.color === WHITE, sendText.color)
  check('AC-04 texto branco sobre o CTA mantém contraste 4,5:1 ou mais', ratio(sendText.color, sendBox.background) >= 4.5, `${ratio(sendText.color, sendBox.background).toFixed(2)}:1`)
  check('CMP-03 CTA primário tem sombra tingida', sendBox.shadow !== 'none', sendBox.shadow)
  check('AC-02 (055) Enviar link lg 48 com raio 12', sendBox.height === '48px' && sendBox.radius === '12px', `${sendBox.height} ${sendBox.radius}`)

  const email = field(page, 'E-mail')
  const emailBox = await boxOf(email)
  check('AC-02 (055) campo md 44 com raio 10 e borda de repouso 1 px', emailBox.radius === '10px' && emailBox.height === '44px' && emailBox.borderWidth === '1px', JSON.stringify(emailBox))

  const back = button(page, 'Voltar ao login')
  const backText = await textOf(back, 'Voltar ao login')
  check('AC-02 (055) Voltar ao login usa action.link', backText.color === TEXT_PINK, backText.color)
  await shot(page, 'recuperar-mobile')

  await send.click()
  const validation = onScreen(page).getByText('Informe um e-mail válido', { exact: true })
  await validation.waitFor()
  check('AC-08 validação de e-mail vazio aparece com texto', await validation.isVisible())
  check('R6 mensagem de validação usa semântica de erro', (await validation.evaluate(el => getComputedStyle(el).color)) === ERROR)
  check('AC-09 campo com erro usa borda de feedback.error', (await boxOf(email)).border === ERROR)
  await shot(page, 'recuperar-validacao')

  // --- Carregando e fluxo feliz pela API local (tela 06 -> tela 07) ---
  await gateRoute(page, '**/auth/forgot-password', { delayMs: 2500 })
  await email.fill(fixtures.tutor.email)
  await send.click()
  await page.waitForTimeout(400)
  check('AC-08 CTA sinaliza carregamento com aria-busy', (await button(page, 'Enviar link').getAttribute('aria-busy')) === 'true')
  check('AC-08 CTA bloqueado enquanto carrega', await button(page, 'Enviar link').isDisabled())
  check('AC-08 Voltar ao login bloqueado durante o envio', await button(page, 'Voltar ao login').isDisabled())
  const lockedBack = await boxOf(button(page, 'Voltar ao login'))
  check('AC-08 link desabilitado no carregamento segue sem caixa', lockedBack.background === 'rgba(0, 0, 0, 0)' && lockedBack.borderWidth === '0px', JSON.stringify(lockedBack))
  await shot(page, 'recuperar-carregando')
  await button(page, 'Redefinir senha').waitFor({ timeout: 20000 })
  check('AC-13 API local devolve o caminho e abre a redefinição', await button(page, 'Redefinir senha').isVisible())
  await page.unroute('**/auth/forgot-password')

  // --- Erro de rede recuperável (tela 06) ---
  const failing = await openPage(browser)
  await openForgot(failing)
  await gateRoute(failing, '**/auth/forgot-password', { fail: true })
  await field(failing, 'E-mail').fill(fixtures.tutor.email)
  await button(failing, 'Enviar link').click()
  const alert = failing.getByRole('alert')
  await alert.first().waitFor({ timeout: 15000 }).catch(() => {})
  const alertText = (await alert.count()) ? (await alert.first().innerText()).trim() : ''
  check('AC-08 erro de rede aparece como alerta com texto', alertText.includes('Verifique sua internet'), alertText)
  check('AC-08 mensagem de erro usa linguagem para o tutor (sem "API")', !/API/.test(alertText))
  check('AC-08 o CTA volta a ficar disponível após o erro', await button(failing, 'Enviar link').isEnabled())
  check('AC-08 o e-mail digitado é preservado após o erro', (await field(failing, 'E-mail').inputValue()) === fixtures.tutor.email)
  check('R6 erro usa semântica de erro', alertText.length > 0 && (await alertColor(alert.first())) === ERROR)
  await shot(failing, 'recuperar-erro')

  // --- Confirmação sem token (aguardando o e-mail) (tela 06) ---
  const waiting = await openPage(browser)
  await openForgot(waiting)
  await waiting.route('**/auth/forgot-password', async route => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST, OPTIONS',
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    return route.fulfill({
      status: 200,
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ success: true, message: SENT_MESSAGE }),
    })
  })
  await field(waiting, 'E-mail').fill(fixtures.tutor.email)
  await button(waiting, 'Enviar link').click()
  const sent = waiting.getByRole('alert')
  await sent.first().waitFor({ timeout: 15000 }).catch(() => {})
  const sentText = (await sent.count()) ? (await sent.first().innerText()).trim() : ''
  check('AC-08 sucesso sem token mostra confirmação com texto', sentText === SENT_MESSAGE, sentText)
  check('R6 confirmação usa semântica de sucesso', (await alertColor(sent.first())) === SUCCESS)
  check('AC-13 sem token a tela permanece em recuperação', await button(waiting, 'Redefinir senha').count() === 0)
  await shot(waiting, 'recuperar-sucesso')
  await waiting.unroute('**/auth/forgot-password')
  await button(waiting, 'Voltar ao login').click()
  await button(waiting, 'Entrar').waitFor()
  check('AC-02 Voltar ao login retorna à entrada', await field(waiting, 'E-mail').isVisible())
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
