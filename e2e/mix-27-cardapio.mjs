import { evidenceFile, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

// Plano 057 parte B: cardápio no padrão v1.1 (passo 2 da configuração).
const plan = '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-27-cardapio.mjs',
  evidence: evidenceFile(plan, 'mix-27-cardapio.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/b-${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const MENU_ROUTE = '**/api/v1/providers/menu**'
const MENU_ERROR = 'Não foi possível conectar. Verifique sua internet e tente novamente.'
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary #C42D6F
const LINK = 'rgb(176, 18, 86)' // action.link #B01256
const SUPPORT_STRONG = 'rgb(0, 98, 95)' // support.strong #00625F (preço)
const CANVAS = 'rgb(247, 243, 241)' // surface.canvas
const SUCCESS = 'rgb(42, 88, 23)' // feedback.success
const SUCCESS_SURFACE = 'rgb(212, 225, 207)' // feedback.successSurface
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const DISABLED_SURFACE = 'rgb(239, 232, 228)' // state.disabledSurface
const BORDER = 'rgb(230, 222, 218)' // border.subtle
const WHITE = 'rgb(255, 255, 255)'

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}

// Telas empilhadas permanecem no DOM: só o primeiro elemento visível conta.
async function visible(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    const item = locator.nth(index)
    if (await item.isVisible()) return item
  }
  return null
}

async function styleOf(locator) {
  return locator.evaluate(el => ({
    color: getComputedStyle(el).color,
    fontSize: getComputedStyle(el).fontSize,
    fontWeight: getComputedStyle(el).fontWeight,
  }))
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

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços' })
  const tabButton = page.getByRole('button', { name: 'Serviços', exact: true })
  await tab.or(tabButton).first().waitFor({ timeout: 20000 })
  if (await tab.count()) await tab.click()
  else await tabButton.click()
}

let browser
try {
  browser = await launchBrowser()

  // --- Erro do cardápio (tela 27): falha de rede mantém texto e nova tentativa ---
  const failing = await openPage(browser)
  await gateRoute(failing, MENU_ROUTE, { fail: true })
  await loginProfessional(failing)
  await openServices(failing)
  await failing.getByText(MENU_ERROR).waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 erro do cardápio mostra texto de falha', (await failing.getByText(MENU_ERROR).count()) > 0)
  check('AC-08 erro do cardápio mantém ação Tentar novamente', await button(failing, 'Tentar novamente').isVisible())
  await shot(failing, 'cardapio-erro')

  // --- Carregando (tela 27): o estado de carregamento tem rótulo acessível ---
  const slow = await openPage(browser)
  await gateRoute(slow, MENU_ROUTE, { delayMs: 2500 })
  await loginProfessional(slow)
  await openServices(slow)
  const loading = slow.getByLabel('Carregando').first()
  await loading.waitFor({ timeout: 5000 }).catch(() => {})
  check('AC-08 cardápio sinaliza carregamento com rótulo', (await slow.getByLabel('Carregando').count()) > 0)
  await shot(slow, 'cardapio-carregando')

  // --- Cardápio carregado (tela 27) ---
  const page = await openPage(browser)
  await loginProfessional(page)
  await openServices(page)
  await page.getByText('Serviços e preços', { exact: true }).first().waitFor({ timeout: 20000 })
  const heading = await visible(page.getByRole('heading', { name: 'Serviços e preços', exact: true }))
  check('AC-08 cabeçalho do cardápio é título de tela', heading !== null)

  // O groomer do seed já configurou: a aba abre o cardápio (canvas G-ServiceMenu), sem passos. O passo 2 é coberto no provider-verification.
  check('057 AC-01 aba Serviços sem StepProgress depois da configuração', await page.getByRole('progressbar', { name: /^Passo / }).count() === 0)

  // Cartão do serviço "Banho" (canvas G-ServiceMenu): célula por porte com preço e duração.
  const card = button(page, 'Editar Banho').locator('xpath=ancestor::div[.//*[normalize-space(.)="Banho"]][1]')
  const cardBox = await card.evaluate(el => {
    const cs = getComputedStyle(el)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, radius: cs.borderRadius }
  })
  check('057 AC-ui cartão de serviço branco, raio 12 e borda 1 px border.subtle', cardBox.background === WHITE && cardBox.radius === '12px' && cardBox.borderWidth === '1px' && cardBox.border === BORDER, JSON.stringify(cardBox))
  const small = card.getByLabel(/^Pequeno: R\$/)
  check('057 AC-05 cartão tem uma célula por porte', await card.getByLabel(/^(Pequeno|Médio|Grande): /).count() === 3)
  if (await small.count()) {
    const cell = await small.evaluate(el => getComputedStyle(el).backgroundColor)
    const price = await small.getByText(/^R\$/).first().evaluate(el => ({ color: getComputedStyle(el).color, font: getComputedStyle(el).fontFamily }))
    check('057 AC-05 célula do porte em surface.canvas', cell === CANVAS, cell)
    check('057 AC-ui preço do porte em support.strong e Nunito', price.color === SUPPORT_STRONG && /Nunito/.test(price.font), JSON.stringify(price))
    check('057 AC-05 célula do porte com ícone dog', await small.locator('svg').count() === 1)
  }

  const active = card.getByText('Ativo', { exact: true }).first()
  check('R6 status Ativo com texto', (await active.count()) > 0)
  if (await active.count()) {
    const badge = await active.evaluate(el => ({ color: getComputedStyle(el).color, background: getComputedStyle(el.parentElement).backgroundColor }))
    check('R6 status Ativo usa semântica de sucesso, não a cor da marca', badge.color === SUCCESS && badge.background === SUCCESS_SURFACE, JSON.stringify(badge))
  }

  const add = button(page, 'Adicionar serviço')
  const addBox = await boxOf(add)
  check('057 AC-ui Adicionar serviço é botão secundário (contorno, texto link)', addBox.background === WHITE && addBox.border === LINK && await styleOf(add.getByText('Adicionar serviço', { exact: true })).then(style => style.color) === LINK, JSON.stringify(addBox))

  const edit = button(page, 'Editar Banho')
  const editText = await styleOf(edit.getByText('Editar', { exact: true }))
  check('057 AC-ui Editar é ação pequena em link, não CTA rosa', (await boxOf(edit)).background !== CTA_PINK && editText.color === LINK, editText.color)
  const toggle = button(page, 'Desativar Banho')
  check('057 AC-ui Desativar é ação terciária em link', (await styleOf(toggle.getByText('Desativar', { exact: true }))).color === LINK)

  const continuar = button(page, 'Salvar')
  const ctaBox = await boxOf(continuar)
  const ctaText = await styleOf(continuar.getByText('Salvar', { exact: true }))
  check('AC-02 Salvar é CTA action.primary com texto branco', ctaBox.background === CTA_PINK && ctaText.color === WHITE, JSON.stringify(ctaBox))
  check('057 AC-01 StepFooter: CTA lg (48)', ctaBox.height === '48px', ctaBox.height)
  const enabledContinue = await visible(continuar)
  check('AC-08 Salvar habilitado com serviço cadastrado', enabledContinue !== null && await enabledContinue.isEnabled())
  await continuar.click()
  await page.getByText('Cardápio salvo.', { exact: true }).waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 Salvar mostra "Cardápio salvo."', await page.getByText('Cardápio salvo.', { exact: true }).isVisible())
  await shot(page, 'cardapio-servicos')

  // --- Desabilitado (tela 27): porte incompleto bloqueia Continuar com texto ---
  const incomplete = await openPage(browser)
  await incomplete.route(MENU_ROUTE, async route => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const json = await response.json()
    // A API envia null para porte sem preço (não string vazia): o cenário usa o mesmo formato.
    json.data.offers = json.data.offers.map(offer => (offer.name === 'Banho' ? { ...offer, prices: { ...offer.prices, large: null } } : offer))
    return route.fulfill({ response, body: JSON.stringify(json), contentType: 'application/json' })
  })
  await loginProfessional(incomplete)
  await openServices(incomplete)
  const issue = incomplete.getByText('Complete a descrição, o preço e a duração de cada porte antes de continuar.')
  await issue.waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 porte incompleto mostra motivo em texto', (await issue.count()) > 0)
  if ((await issue.count()) > 0) {
    const issueStyle = await styleOf(issue.first())
    check('R6 motivo de bloqueio em semântica de erro', issueStyle.color === ERROR, issueStyle.color)
  }
  const blocked = button(incomplete, 'Salvar')
  check('AC-08 Salvar desabilitado com porte incompleto', await blocked.isDisabled())
  const blockedBox = await boxOf(blocked)
  check('AC-08 Salvar desabilitado sem preenchimento de marca', blockedBox.background === DISABLED_SURFACE, JSON.stringify(blockedBox))
  await shot(incomplete, 'cardapio-incompleto')

  // --- Vazio (tela 27): sem serviços, o texto e a ação de adicionar seguem visíveis ---
  const empty = await openPage(browser)
  await empty.route(MENU_ROUTE, route => {
    if (route.request().method() !== 'GET') return route.continue()
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { offers: [], suggestions: [], types: [], categories: [] } }),
    })
  })
  await loginProfessional(empty)
  await openServices(empty)
  await empty.getByText('Nenhum serviço', { exact: true }).waitFor({ timeout: 15000 }).catch(() => {})
  check('AC-08 cardápio vazio mostra título e descrição', (await empty.getByText('Nenhum serviço', { exact: true }).count()) > 0)
  check('AC-08 cardápio vazio mantém Adicionar serviço', await button(empty, 'Adicionar serviço').isVisible())
  const emptyContinue = await visible(button(empty, 'Continuar').or(button(empty, 'Salvar')))
  check('AC-08 Continuar desabilitado com cardápio vazio', emptyContinue !== null && await emptyContinue.isDisabled())
  await shot(empty, 'cardapio-vazio')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
