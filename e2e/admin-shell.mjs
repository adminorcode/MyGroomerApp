import { appUrl, evidenceFile, fixtures, gateRoute, launchBrowser, loginAdmin, loginProfessional, loginTutor, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Épico 060, ticket 061 — navegação e acesso do admin.
// AC-01 só a área de admin e "Sair" volta ao login · AC-02 menu lateral em 1440 e seções sem corte em 390/320
// AC-03 tutor e profissional não abrem /admin · AC-04 atalhos do Início derivados das seções · AC-05 loginAdmin
// AC-ui carregando e erro na troca de sessão.
const plan = '060-admin-area/061-admin-shell'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-shell.mjs',
  evidence: evidenceFile(plan, 'admin-shell.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
const SIDE_WIDTH = 240
const BOTTOM_ITEM_MIN_WIDTH = 80
const NARROW_320 = { width: 320, height: 700 }

const adminTablist = page => page.getByRole('tablist', { name: 'Seções da área de admin' })

/** Nenhuma aba de tutor ou profissional exposta (D02). */
async function foreignTabs(page) {
  const names = ['Agendamentos', 'Agenda', 'Solicitações', 'Serviços', 'Mensagens', 'Conta']
  let visible = 0
  for (const name of names) {
    const tabs = page.getByRole('tab', { name, exact: true })
    for (let index = 0; index < await tabs.count(); index += 1) if (await tabs.nth(index).isVisible()) visible += 1
  }
  return visible
}

async function adminTabs(page) {
  const tabs = adminTablist(page).getByRole('tab')
  const result = []
  for (let index = 0; index < await tabs.count(); index += 1) {
    const tab = tabs.nth(index)
    result.push({
      name: await tab.getAttribute('aria-label'),
      selected: await tab.getAttribute('aria-selected'),
      box: await tab.boundingBox(),
      // Texto do rótulo inteiro: nada além da largura do próprio elemento (sem reticências).
      clipped: await tab.evaluate(el => [...el.querySelectorAll('div[dir], span, div')]
        .filter(node => node.childElementCount === 0 && node.textContent.trim())
        .some(node => node.scrollWidth > node.clientWidth + 1)),
    })
  }
  return result
}

async function confirmSignOut(page) {
  page.once('dialog', dialog => dialog.accept())
  await page.getByTestId('admin-sign-out').filter({ visible: true }).first().click()
  await page.getByRole('button', { name: 'Entrar', exact: true }).waitFor({ timeout: 20000 })
}

async function narrowChecks(browser, size, label) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.setViewportSize(size)
  await loginAdmin(page)
  const bottom = page.getByTestId('admin-bottom-nav')
  check(`AC-02 ${label}: barra de seções embaixo, sem coluna lateral`, await bottom.isVisible() && await page.getByTestId('admin-side-nav').count() === 0)
  const tabs = await adminTabs(page)
  check(`AC-02 ${label}: seções no menu`, tabs.length >= 1, JSON.stringify(tabs.map(tab => tab.name)))
  for (const tab of tabs) {
    // Sem corte: rótulo inteiro e item com largura mínima; se não couber na tela, a barra rola até ele.
    await adminTablist(page).getByRole('tab', { name: tab.name, exact: true }).scrollIntoViewIfNeeded()
    const box = await adminTablist(page).getByRole('tab', { name: tab.name, exact: true }).boundingBox()
    check(`AC-02 ${label}: "${tab.name}" sem corte`, !tab.clipped && box && box.width >= BOTTOM_ITEM_MIN_WIDTH && box.x >= 0 && box.x + box.width <= size.width + 1, JSON.stringify(box))
  }
  const barBox = await bottom.boundingBox()
  check(`AC-02 ${label}: barra colada ao pé da tela`, barBox && Math.abs(barBox.y + barBox.height - size.height) <= 1, JSON.stringify(barBox))
  const signOut = page.getByTestId('admin-sign-out').filter({ visible: true }).first()
  const signOutBox = await signOut.boundingBox()
  check(`AC-01 ${label}: "Sair" visível no topo, alvo ≥ 44`, signOutBox && signOutBox.height >= 44 && signOutBox.x + signOutBox.width <= size.width + 1, JSON.stringify(signOutBox))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(`AC-ui ${label}: sem rolagem horizontal da página`, overflow <= 0, `excesso ${overflow}`)
  check(`AC-01 ${label}: sem abas de tutor ou profissional`, await foreignTabs(page) === 0)
  await shot(page, `admin-home-${label}`)
  await confirmSignOut(page)
  check(`AC-01 ${label}: "Sair" volta ao login`, await page.getByTestId('admin-area').count() === 0)
  await page.context().close()
}

async function refusedForRole(browser, role, login) {
  const page = await openPage(browser, { viewport: 'desktop' })
  await login(page)
  for (const path of ['/admin', '/admin/usuarios']) {
    await page.goto(`${appUrl}${path}`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tablist').first().waitFor({ timeout: 30000 })
    // A pilha do papel monta; nada da área de admin aparece.
    await page.waitForTimeout(500)
    const adminCount = await page.getByTestId('admin-area').count() + await page.getByTestId('admin-home').count()
    const ownTab = role === 'tutor' ? 'Agendamentos' : 'Agenda'
    const own = await page.getByRole('tab', { name: ownTab, exact: true }).first().isVisible()
    check(`AC-03 ${role} em ${path}: não abre a área de admin`, adminCount === 0 && own, `admin=${adminCount} aba própria=${own}`)
  }
  await shot(page, `recusa-${role}-admin-url`)
  await page.context().close()
}

const browser = await launchBrowser()
try {
  // --- 1440: troca de sessão com erro e carregando, área de admin e menu lateral.
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await openLogin(page)
    await page.getByRole('textbox', { name: 'E-mail' }).fill(fixtures.admin.email)
    await page.getByRole('textbox', { name: 'Senha' }).fill('senha-errada')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.getByTestId('login-alert').waitFor({ timeout: 15000 })
    check('AC-ui erro na troca de sessão: senha errada fica no login com aviso', await page.getByTestId('admin-area').count() === 0)

    await gateRoute(page, '**/auth/login', { fail: true })
    await page.getByRole('textbox', { name: 'Senha' }).fill(fixtures.admin.password)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.getByTestId('login-alert').waitFor({ timeout: 15000 })
    check('AC-ui erro de rede na troca de sessão: aviso e continua no login', await page.getByTestId('admin-area').count() === 0)
    await shot(page, 'login-erro-1440')
    await page.unroute('**/auth/login')

    await gateRoute(page, '**/auth/login', { delayMs: 2500 })
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.waitForTimeout(400)
    const busy = page.getByRole('button', { name: 'Entrar', exact: true })
    check('AC-ui carregando na troca de sessão: "Entrar" desabilitado durante o pedido', await busy.isDisabled().catch(() => false) || await busy.getAttribute('aria-busy') === 'true' || await busy.getAttribute('aria-disabled') === 'true')
    await shot(page, 'login-carregando-1440')
    await page.getByTestId('admin-home').waitFor({ timeout: 20000 })
    await page.unroute('**/auth/login')

    check('AC-01 login admin abre a área de admin', await page.getByTestId('admin-area').waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false))
    check('AC-01 URL da área de admin', new URL(page.url()).pathname.startsWith('/admin'), page.url())
    check('AC-01 sem abas de tutor ou profissional', await foreignTabs(page) === 0)
    const side = page.getByTestId('admin-side-nav')
    const sideBox = await side.boundingBox()
    check('AC-02 1440: menu fixo na lateral esquerda, altura toda', sideBox && sideBox.x === 0 && Math.abs(sideBox.width - SIDE_WIDTH) <= 1 && sideBox.height >= 899, JSON.stringify(sideBox))
    check('AC-02 1440: sem barra inferior', await page.getByTestId('admin-bottom-nav').count() === 0)
    const tabs = await adminTabs(page)
    check('AC-02 1440: "Início" é a seção ativa', tabs.some(tab => tab.name === 'Início' && tab.selected === 'true'), JSON.stringify(tabs))
    check('AC-02 1440: rótulos inteiros', tabs.every(tab => !tab.clipped))
    const activeColor = await adminTablist(page).getByRole('tab', { name: 'Início', exact: true }).locator('div[dir="auto"]').last().evaluate(el => getComputedStyle(el).color).catch(() => '')
    check('AC-ui 1440: seção ativa em action.link', activeColor === color.action.link, activeColor)

    // 071: no computador o menu lateral leva às seções; o Início troca os atalhos por "Pede sua atenção".
    const shortcuts = await page.locator('[data-testid$="-shortcut"]').count()
    check('071 1440: sem atalhos repetindo o menu lateral', shortcuts === 0, `atalhos=${shortcuts}`)
    check('071 1440: "Pede sua atenção" com cadastros e denúncias', await page.getByTestId('admin-attention').isVisible()
      && await page.getByTestId('admin-attention-verifications').isVisible() && await page.getByTestId('admin-attention-reports').isVisible())
    await page.getByTestId('admin-attention-verifications-count').waitFor({ timeout: 15000 })
    check('071 1440: contagem de cadastros em análise', /^\d+$/.test((await page.getByTestId('admin-attention-verifications-count').innerText()).trim()))
    await shot(page, 'admin-home-1440')

    // URL direta e URL de outro papel continuam na área de admin.
    await page.goto(`${appUrl}/admin`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-home').waitFor({ timeout: 30000 })
    check('AC-01 /admin recarregado abre o Início do admin', true)
    await page.goto(`${appUrl}/rendimentos`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-area').waitFor({ timeout: 30000 })
    check('AC-01 URL de profissional com conta admin fica na área de admin', await foreignTabs(page) === 0)

    await confirmSignOut(page)
    check('AC-01 1440: "Sair" volta ao login', await page.getByTestId('admin-area').count() === 0)
    await page.goto(`${appUrl}/admin`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Entrar', exact: true }).waitFor({ timeout: 30000 })
    check('AC-03 visitante em /admin vê o login', await page.getByTestId('admin-area').count() === 0)
    await page.context().close()
  }

  // --- Celular 390 e 320: seções sem corte e "Sair" no topo.
  await narrowChecks(browser, { width: 390, height: 844 }, '390')
  await narrowChecks(browser, NARROW_320, '320')

  // --- AC-03: tutor e profissional digitando a URL.
  await refusedForRole(browser, 'tutor', loginTutor)
  await refusedForRole(browser, 'profissional', loginProfessional)
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
