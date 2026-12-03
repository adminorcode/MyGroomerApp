// Plano 055 — Telas de acesso no padrão v1.1: medidas (AC-01, AC-02, AC-03, AC-04, AC-06)
// e capturas de cada quadro do canvas em 390 × 844 e 1440 × 900.
import { appUrl, evidenceFile, fixtures, launchBrowser, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = '055-telas-acesso-v11'
const run = startRun({ command: 'node --import ./e2e/preload.mjs e2e/access-v11.mjs', evidence: evidenceFile(plan, 'access-v11.log') })
const { check } = run
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByRole('textbox', { name, exact: true })
const active = page => page.locator(':not([aria-hidden="true"]):not([aria-hidden="true"] *)')
const ACTION = 'rgb(196, 45, 111)' // action.primary #C42D6F
const LINK = 'rgb(176, 18, 86)' // action.link #B01256
const BAND = 'rgb(251, 241, 236)' // surface.band #FBF1EC
const INK = 'rgb(73, 47, 53)' // text.primary #492F35
const WHITE = 'rgb(255, 255, 255)'
const ERROR = 'rgb(140, 58, 34)' // feedback.error #8C3A22

async function settle(page) {
  await page.waitForTimeout(450)
}
async function shot(page, name) {
  await settle(page)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
}
async function visible(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) if (await locator.nth(index).isVisible()) return locator.nth(index)
  return locator.first()
}
async function box(locator) {
  return (await visible(locator)).evaluate(el => {
    const cs = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    return { bg: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, radius: cs.borderTopLeftRadius, height: Math.round(rect.height), width: Math.round(rect.width), y: Math.round(rect.y), x: Math.round(rect.x) }
  })
}
// A caixa visível do MGButton é o primeiro filho do alvo de toque.
async function buttonFace(page, name) {
  return (await visible(button(page, name))).evaluate(el => {
    const face = el.firstElementChild ?? el
    const cs = getComputedStyle(face)
    return { bg: cs.backgroundColor, border: cs.borderTopColor, height: Math.round(face.getBoundingClientRect().height), radius: cs.borderTopLeftRadius }
  })
}
async function textStyle(page, text) {
  return (await visible(active(page).getByText(text, { exact: true }))).evaluate(el => ({ color: getComputedStyle(el).color, family: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize }))
}
async function paint(locator) {
  return (await visible(locator)).evaluate(el => {
    let node = el
    while (node && ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(node).backgroundColor)) node = node.parentElement
    return node ? getComputedStyle(node).backgroundColor : 'nenhuma'
  })
}
async function noHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
}
// AC-01: nenhum campo solto sobre o canvas; todo campo fica sobre a folha branca.
async function fieldsOnSheet(page) {
  const inputs = active(page).locator('input')
  const count = await inputs.count()
  for (let index = 0; index < count; index += 1) {
    const input = inputs.nth(index)
    if (!(await input.isVisible())) continue
    const parentPaint = await input.evaluate(el => {
      let node = el.parentElement
      while (node && ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(node).backgroundColor)) node = node.parentElement
      return node ? getComputedStyle(node).backgroundColor : 'nenhuma'
    })
    if (parentPaint !== WHITE) return false
  }
  return true
}
// AC-06: o botão principal continua inteiro na janela com o último campo em foco e a
// janela reduzida à altura que sobra com o teclado do celular aberto (844 − 336).
async function keyboardOpen(page, lastField, cta, name) {
  await page.setViewportSize({ width: 390, height: 508 })
  await (await visible(lastField)).focus()
  await (await visible(lastField)).scrollIntoViewIfNeeded()
  await settle(page)
  const target = await visible(button(page, cta))
  await target.scrollIntoViewIfNeeded()
  const bounds = await target.boundingBox()
  check(`AC-06 ${name}: ${cta} alcançável com o teclado aberto`, Boolean(bounds) && bounds.y >= 0 && bounds.y + bounds.height <= 508 + 1, JSON.stringify(bounds))
  await shot(page, `${name}-teclado-aberto`)
  await page.setViewportSize({ width: 390, height: 844 })
}

let browser
try {
  browser = await launchBrowser()
  for (const viewport of ['mobile', 'desktop']) {
    const suffix = viewport === 'mobile' ? '390' : 'desktop'
    const page = await openPage(browser, { viewport })

    // --- Login (marco) ---
    await openLogin(page)
    await active(page).getByText('Acesse sua conta', { exact: true }).waitFor()
    check(`AC-01 Login com faixa rosa (${suffix})`, await paint(active(page).getByText('Acesse sua conta', { exact: true })) === ACTION)
    check(`AC-01 título do Login em branco (${suffix})`, (await textStyle(page, 'Acesse sua conta')).color === WHITE)
    check(`AC-01 campos do Login sobre a folha branca (${suffix})`, await fieldsOnSheet(page))
    const enter = await buttonFace(page, 'Entrar')
    check(`AC-02 Entrar lg 48 em action.primary (${suffix})`, enter.height === 48 && enter.bg === ACTION && enter.radius === '12px', JSON.stringify(enter))
    const email = await box(field(page, 'E-mail'))
    check(`AC-02 campo md 44 com raio 10 (${suffix})`, email.height === 44 && email.radius === '10px', JSON.stringify(email))
    check(`AC-02 link Esqueci minha senha em action.link (${suffix})`, (await textStyle(page, 'Esqueci minha senha')).color === LINK)
    check(`AC-06 Login sem rolagem horizontal (${suffix})`, await noHorizontalScroll(page))
    await shot(page, `login-${suffix}`)

    // --- Login — erro (credencial recusada pela API local) ---
    await field(page, 'E-mail').fill(fixtures.tutor.email)
    await field(page, 'Senha').fill('senha-errada')
    await button(page, 'Entrar').click()
    const alert = active(page).getByRole('alert').filter({ hasText: 'E-mail ou senha inválidos' })
    await alert.first().waitFor({ timeout: 20000 })
    check(`AC-03 erro de credencial em alerta acessível (${suffix})`, await alert.count() === 1)
    const passwordBox = await box(field(page, 'Senha'))
    check(`AC-03 senha com borda de erro 2 px (${suffix})`, passwordBox.border === ERROR && passwordBox.borderWidth === '2px', JSON.stringify(passwordBox))
    check(`AC-03 mensagem junto do campo com ícone (${suffix})`, await active(page).getByText('Confira o e-mail e a senha.', { exact: true }).isVisible()
      && await active(page).getByText('Confira o e-mail e a senha.', { exact: true }).evaluate(el => Boolean(el.parentElement?.querySelector('svg'))))
    check(`AC-03 alerta acima dos campos (${suffix})`, (await alert.first().boundingBox()).y < (await box(field(page, 'E-mail'))).y)
    await shot(page, `login-erro-${suffix}`)
    await field(page, 'Senha').fill('outra')
    check(`AC-03 editar a senha limpa o destaque de erro (${suffix})`, await alert.count() === 0)
    if (viewport === 'mobile') await keyboardOpen(page, field(page, 'Senha'), 'Entrar', 'login')

    // --- Boas-vindas (marco) ---
    await button(page, 'Não tem uma conta? Cadastre-se').click()
    await button(page, 'Sou tutor').waitFor()
    check(`AC-01 boas-vindas com faixa rosa (${suffix})`, await paint(page.getByTestId('auth-brand').filter({ visible: true }).first()) === ACTION)
    const tutor = await buttonFace(page, 'Sou tutor')
    const pro = await buttonFace(page, 'Sou profissional')
    check(`AC-02 Sou tutor lg 48 em action.primary (${suffix})`, tutor.height === 48 && tutor.bg === ACTION, JSON.stringify(tutor))
    check(`AC-02 Sou profissional lg 48 em contorno action.link (${suffix})`, pro.height === 48 && pro.border === LINK && pro.bg === WHITE, JSON.stringify(pro))
    check(`AC-06 boas-vindas sem rolagem horizontal (${suffix})`, await noHorizontalScroll(page))
    await shot(page, `welcome-${suffix}`)

    // --- Cadastro do tutor (BandSheet) ---
    await button(page, 'Sou tutor').click()
    await field(page, 'Nome completo').waitFor()
    check(`AC-01 cadastro do tutor com faixa clara surface.band (${suffix})`, await paint(active(page).getByRole('heading', { name: 'Criar minha conta' })) === BAND)
    check(`AC-01 título da faixa clara em text.primary (${suffix})`, (await textStyle(page, 'Criar minha conta')).color === INK)
    check(`AC-01 campos do tutor sobre a folha branca (${suffix})`, await fieldsOnSheet(page))
    const create = await buttonFace(page, 'Criar conta')
    check(`AC-02 Criar conta lg 48 (${suffix})`, create.height === 48 && create.bg === ACTION, JSON.stringify(create))
    await field(page, 'Telefone').pressSequentially('11987654321', { delay: 10 })
    check(`AC-mascara telefone do tutor mascarado ao digitar (${suffix})`, await field(page, 'Telefone').inputValue() === '(11) 98765-4321')
    await shot(page, `cadastro-tutor-${suffix}`)
    if (viewport === 'mobile') await keyboardOpen(page, field(page, 'Senha'), 'Criar conta', 'cadastro-tutor')
    await (await visible(button(page, 'Voltar'))).click()

    // --- Cadastro profissional — passo 1 (BandSheet + StepProgress + StepFooter) ---
    await button(page, 'Sou profissional').click()
    await field(page, 'CPF / CNPJ').waitFor()
    await active(page).getByRole('checkbox').first().waitFor({ timeout: 20000 })
    await shot(page, `cadastro-profissional-passo1-${suffix}`)
    check(`AC-04 Passo 1 de 5 · Cadastro (${suffix})`, await active(page).getByText('Passo 1 de 5 · Cadastro', { exact: true }).isVisible())
    check(`AC-04 progresso acessível (${suffix})`, await active(page).getByRole('progressbar', { name: 'Passo 1 de 5: Cadastro' }).count() === 1)
    check(`AC-04 link Salvar e terminar depois (${suffix})`, await active(page).getByRole('link', { name: 'Salvar e terminar depois' }).isVisible())
    check(`AC-01 cadastro profissional sobre a folha branca (${suffix})`, await fieldsOnSheet(page))
    const option = active(page).getByRole('checkbox').first()
    await option.click()
    const chosen = await option.evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopColor, width: getComputedStyle(el).borderTopWidth }))
    check(`AC-02 seleção pela D-04 sem rosa claro (${suffix})`, chosen.bg === WHITE && chosen.border === INK && chosen.width === '2px', JSON.stringify(chosen))
    const next = await buttonFace(page, 'Continuar')
    check(`AC-02 Continuar lg 48 (${suffix})`, next.height === 48 && next.bg === ACTION, JSON.stringify(next))
    await field(page, 'Telefone').pressSequentially('1133224455', { delay: 10 })
    check(`AC-mascara telefone fixo do profissional (${suffix})`, await field(page, 'Telefone').inputValue() === '(11) 3322-4455')
    await field(page, 'CPF / CNPJ').pressSequentially('52998224725', { delay: 10 })
    check(`AC-mascara CPF mascarado (${suffix})`, await field(page, 'CPF / CNPJ').inputValue() === '529.982.247-25')
    await option.click()
    await field(page, 'Telefone').fill('')
    await field(page, 'CPF / CNPJ').fill('')
    if (viewport === 'mobile') await keyboardOpen(page, field(page, 'Senha'), 'Continuar', 'cadastro-profissional')
    await (await visible(button(page, 'Voltar'))).click()
    await button(page, 'Já tem uma conta? Entrar').click()

    // --- Esqueci minha senha (BandSheet) ---
    await button(page, 'Esqueci minha senha').click()
    await button(page, 'Enviar link').waitFor()
    check(`AC-01 esqueci a senha em BandSheet (${suffix})`, await paint(active(page).getByRole('heading', { name: 'Esqueci minha senha' })) === BAND)
    check(`AC-02 Enviar link lg 48 (${suffix})`, (await buttonFace(page, 'Enviar link')).height === 48)
    await shot(page, `esqueci-senha-${suffix}`)
    if (viewport === 'mobile') await keyboardOpen(page, field(page, 'E-mail'), 'Enviar link', 'esqueci-senha')

    // --- Nova senha (BandSheet), pelo caminho local real ---
    await field(page, 'E-mail').fill(fixtures.tutor.email)
    await button(page, 'Enviar link').click()
    await button(page, 'Redefinir senha').waitFor({ timeout: 20000 })
    check(`AC-01 nova senha em BandSheet (${suffix})`, await paint(active(page).getByRole('heading', { name: 'Crie uma nova senha' })) === BAND)
    check(`AC-02 Redefinir senha lg 48 (${suffix})`, (await buttonFace(page, 'Redefinir senha')).height === 48)
    await shot(page, `nova-senha-${suffix}`)
    if (viewport === 'mobile') await keyboardOpen(page, field(page, 'Nova senha'), 'Redefinir senha', 'nova-senha')

    // --- Nova senha — sucesso (SuccessHero), resposta simulada para não trocar a senha da conta fixa ---
    await page.route('**/auth/password-reset', route => route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, PATCH, OPTIONS' } })
      : route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ message: 'ok' }) }))
    await field(page, 'Nova senha').fill('LocalTest#2027')
    await button(page, 'Redefinir senha').click()
    await active(page).getByText('Senha redefinida', { exact: true }).waitFor({ timeout: 20000 })
    check(`AC-01 sucesso da nova senha em rosa (SuccessHero) (${suffix})`, await paint(active(page).getByText('Senha redefinida', { exact: true })) === ACTION && (await textStyle(page, 'Senha redefinida')).color === WHITE)
    check(`AC-02 Ir para o login lg 48 (${suffix})`, (await buttonFace(page, 'Ir para o login')).height === 48)
    await shot(page, `nova-senha-sucesso-${suffix}`)
    await page.unroute('**/auth/password-reset')
    await button(page, 'Ir para o login').click()
    await button(page, 'Entrar').waitFor()

    // --- Verificação de e-mail (marco) ---
    const verify = await openPage(browser, { viewport })
    await verify.goto(`${appUrl}/verify-email?email=${encodeURIComponent('marina@exemplo.com')}`, { waitUntil: 'domcontentloaded' })
    await active(verify).getByText('Confira seu e-mail', { exact: true }).waitFor({ timeout: 90000 })
    check(`AC-01 verificação com faixa rosa (${suffix})`, await paint(active(verify).getByText('Confira seu e-mail', { exact: true })) === ACTION)
    check(`AC-01 verificação: Conta criada. Falta só um passo. (${suffix})`, await active(verify).getByText('Conta criada. Falta só um passo.', { exact: true }).isVisible())
    check(`AC-05 verificação mostra o e-mail cadastrado (${suffix})`, await active(verify).getByText('marina@exemplo.com', { exact: true }).isVisible())
    check(`AC-06 verificação sem rolagem horizontal (${suffix})`, await noHorizontalScroll(verify))
    await shot(verify, `verificacao-email-${suffix}`)
    await verify.context().close()
    await page.context().close()
  }
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
