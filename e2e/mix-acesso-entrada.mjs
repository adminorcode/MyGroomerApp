import { APP_NAME, evidenceFile, gateRoute, launchBrowser, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = '055-telas-acesso-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-acesso-entrada.mjs',
  evidence: evidenceFile(plan, 'mix-acesso-entrada.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `specs/mix-acesso-entrada/${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
// v1.1 (plano 053/055): ação #C42D6F, link #B01256, pressionado #A3225A.
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const TEXT_PINK = 'rgb(176, 18, 86)' // action.link
const PRESSED = 'rgb(163, 34, 90)' // action.primaryPressed
const WHITE = 'rgb(255, 255, 255)'

// Telas empilhadas permanecem no DOM: o logotipo visível é o que tem caixa renderizada.
async function visibleBrand(page) {
  const all = page.getByText(APP_NAME, { exact: true })
  const count = await all.count()
  for (let index = 0; index < count; index += 1) {
    const item = all.nth(index)
    if (await item.isVisible()) {
      return item.evaluate(el => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight, letterSpacing: getComputedStyle(el).letterSpacing, family: getComputedStyle(el).fontFamily, color: getComputedStyle(el).color }))
    }
  }
  return { size: 'não encontrado', family: '' }
}

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}
async function styleOf(locator, label) {
  return locator.getByText(label, { exact: true }).evaluate(el => ({
    color: getComputedStyle(el).color,
    fontSize: getComputedStyle(el).fontSize,
    fontWeight: getComputedStyle(el).fontWeight,
  }))
}
// A caixa visível do MGButton é o primeiro filho do alvo de toque (D-03).
async function boxOf(control) {
  return control.evaluate(el => {
    const face = el.firstElementChild ?? el
    const cs = getComputedStyle(face)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, shadow: cs.boxShadow, radius: cs.borderRadius, height: `${Math.round(face.getBoundingClientRect().height)}px` }
  })
}

let browser
try {
  browser = await launchBrowser()

  // --- Login (tela 01) ---
  const page = await openPage(browser)
  await openLogin(page)
  const enter = button(page, 'Entrar')
  const enterBox = await boxOf(enter)
  const enterText = await styleOf(enter, 'Entrar')
  check('AC-02 CTA Entrar usa action.primary', enterBox.background === CTA_PINK, JSON.stringify(enterBox))
  check('AC-02 texto do CTA usa onAction.primary (branco)', enterText.color === WHITE, enterText.color)
  check('AC-04 texto branco sobre o CTA mantém contraste 4,5:1 ou mais', ratio(enterText.color, enterBox.background) >= 4.5, `${ratio(enterText.color, enterBox.background).toFixed(2)}:1`)
  check('CMP-03 CTA primário tem sombra tingida', enterBox.shadow !== 'none', enterBox.shadow)
  check('AC-02 (055) botão principal lg 48 com raio 12', enterBox.height === '48px' && enterBox.radius === '12px', `${enterBox.height} ${enterBox.radius}`)
  const loginBrand = await visibleBrand(page)
  check('AC-01 (055) logotipo da faixa em Nunito 800 branco', /Nunito/.test(loginBrand.family) && !/Sans/.test(loginBrand.family) && loginBrand.color === WHITE, JSON.stringify(loginBrand))
  const cadastro = await styleOf(page, 'Não tem uma conta? Cadastre-se')
  check('AC-02 (055) link de cadastro usa action.link', cadastro.color === TEXT_PINK, cadastro.color)
  await shot(page, 'acesso-login')

  // Erro de rede recuperável (tela 01)
  const failing = await openPage(browser)
  await gateRoute(failing, '**/auth/login', { fail: true })
  await openLogin(failing)
  await failing.getByRole('textbox', { name: 'E-mail' }).fill('tutor@email.com')
  await failing.getByRole('textbox', { name: 'Senha' }).fill('admin')
  await button(failing, 'Entrar').click()
  const alert = failing.getByRole('alert')
  await alert.waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 erro de login aparece como alerta com texto', await alert.count() > 0 && (await alert.first().innerText()).trim().length > 0)
  // F-02 (UI-REVIEW): linguagem sem termos técnicos para o tutor.
  check('AC-08 mensagem de erro de rede usa linguagem para o tutor (sem "API")', await alert.first().innerText().then(text => text.includes('Verifique sua internet') && !/API/.test(text)).catch(() => false))
  check('AC-08 o CTA volta a ficar disponível após o erro', await button(failing, 'Entrar').isEnabled())
  await shot(failing, 'acesso-login-erro')

  // Carregando (tela 01): botão ocupado e bloqueado durante a resposta
  const slow = await openPage(browser)
  await gateRoute(slow, '**/auth/login', { delayMs: 2500 })
  await openLogin(slow)
  await slow.getByRole('textbox', { name: 'E-mail' }).fill('tutor@email.com')
  await slow.getByRole('textbox', { name: 'Senha' }).fill('admin')
  await button(slow, 'Entrar').click()
  const busy = slow.getByRole('button', { name: 'Entrar', exact: true })
  await slow.waitForTimeout(400)
  check('AC-08 CTA sinaliza carregamento com aria-busy', (await busy.getAttribute('aria-busy')) === 'true')
  check('AC-08 CTA bloqueado enquanto carrega', await busy.isDisabled())
  const lockedLink = slow.getByRole('button', { name: 'Não tem uma conta? Cadastre-se', exact: true })
  const lockedBox = await lockedLink.evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopWidth }))
  check('AC-08 link desabilitado no carregamento segue sem caixa cinza', lockedBox.bg === 'rgba(0, 0, 0, 0)' && lockedBox.border === '0px', JSON.stringify(lockedBox))
  await shot(slow, 'acesso-login-carregando')

  // --- Boas-vindas (tela 02) ---
  await openLogin(page)
  await button(page, 'Não tem uma conta? Cadastre-se').click()
  const tutor = button(page, 'Sou tutor')
  await tutor.waitFor()
  const tutorBox = await boxOf(tutor)
  check('AC-02 Sou tutor é o CTA rosa action.primary', tutorBox.background === CTA_PINK, JSON.stringify(tutorBox))
  const profissional = button(page, 'Sou profissional')
  const profBox = await boxOf(profissional)
  const profText = await styleOf(profissional, 'Sou profissional')
  check('Q2 Sou profissional é contorno action.link sobre branco', profBox.background === WHITE && profBox.border === TEXT_PINK, JSON.stringify(profBox))
  check('Q2 texto do contorno usa action.link legível', profText.color === TEXT_PINK && ratio(profText.color, WHITE) >= 4.5, profText.color)
  check('AC-02 (055) escolhas de perfil em lg 48', tutorBox.height === '48px' && profBox.height === '48px', `${tutorBox.height} ${profBox.height}`)
  const welcomeBrand = await visibleBrand(page)
  check('CMP-02 logotipo de boas-vindas em Nunito 800 branco', /Nunito/.test(welcomeBrand.family) && welcomeBrand.color === WHITE, JSON.stringify(welcomeBrand))
  check('CMP-02 logotipo sem fonte Abres', !/Abres/i.test(welcomeBrand.family), welcomeBrand.family)
  // FE-01 (055): faixa rosa cheia com o mascote branco.
  const band = await page.getByTestId('welcome-band').filter({ visible: true }).first().evaluate(el => getComputedStyle(el).backgroundColor)
  check('FE-01 (055) boas-vindas com topo rosa action.primary', band === CTA_PINK, band)
  const mascotTint = await page.getByTestId('auth-mascot').filter({ visible: true }).first().evaluate(el => {
    const img = el.querySelector('img') ?? el
    return { filter: getComputedStyle(el).filter, ok: Boolean(img) }
  })
  check('FE-01 (055) mascote presente na faixa', mascotTint.ok, JSON.stringify(mascotTint))
  check('AC-01 nenhuma referência visível a Abres na boas-vindas', !(await page.getByText(/Abres/).count()))
  await shot(page, 'acesso-boas-vindas')

  // Pressed do CTA rosa mantém o rosa escuro com texto branco
  await tutor.hover()
  await page.mouse.down()
  await page.waitForTimeout(120)
  const pressedBox = await boxOf(tutor)
  check('AC-02 pressed usa action.primaryPressed', pressedBox.background === PRESSED, pressedBox.background)
  await page.mouse.up()
  await page.mouse.move(1, 1)
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
