import { APP_NAME, evidenceFile, gateRoute, launchBrowser, loginTutor, openCoverageFilters, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '056-telas-tutor-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-08-inicio.mjs',
  evidence: evidenceFile(plan, 'mix-08-inicio.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))

// v1.1 (plano 056, quadro Tela-Home-v11).
const SUPPORT = 'rgb(0, 122, 119)' // support.default
const CANVAS = 'rgb(247, 243, 241)' // surface.canvas
const WHITE = 'rgb(255, 255, 255)' // surface.default
const BAND = 'rgb(251, 241, 236)' // surface.band
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary
const BORDER_CONTROL = 'rgb(143, 133, 130)' // border.control
const ERROR = 'rgb(140, 58, 34)' // feedback.error

const named = (page, role, name) => page.getByRole(role, { name, exact: true })

// Telas empilhadas permanecem no DOM: só vale o elemento visível.
async function visible(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    const item = locator.nth(index)
    if (await item.isVisible()) return item
  }
  return null
}

async function inspect(locator, read) {
  const item = await visible(locator)
  return item ? item.evaluate(read) : null
}

async function countVisible(locator) {
  const count = await locator.count()
  let total = 0
  for (let index = 0; index < count; index += 1) {
    if (await locator.nth(index).isVisible()) total += 1
  }
  return total
}

async function isEnabledVisible(locator) {
  const item = await visible(locator)
  return item ? item.isEnabled() : false
}

function readStyle(el) {
  const TEAL_BAND = 'rgb(22, 125, 131)'
  const cs = getComputedStyle(el)
  let effective = 'rgb(255, 255, 255)'
  for (let node = el; node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor
    if (bg !== 'rgba(0, 0, 0, 0)') {
      effective = bg
      break
    }
  }
  let tealAncestor = false
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (getComputedStyle(node).backgroundColor === TEAL_BAND) {
      tealAncestor = true
      break
    }
  }
  return {
    color: cs.color,
    background: cs.backgroundColor,
    effective,
    tealAncestor,
    fontSize: cs.fontSize,
    lineHeight: cs.lineHeight,
    fontWeight: cs.fontWeight,
    textTransform: cs.textTransform,
    radius: cs.borderRadius,
    borderWidth: cs.borderTopWidth,
  }
}

function readDisc(el) {
  const PINK = 'rgb(252, 229, 237)'
  const node = [...el.querySelectorAll('div')].find(div => getComputedStyle(div).backgroundColor === PINK)
  if (!node) return null
  const cs = getComputedStyle(node)
  return { background: cs.backgroundColor, width: cs.width, height: cs.height, radius: cs.borderRadius }
}

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

let browser
try {
  browser = await launchBrowser()

  // --- Início com categorias carregadas (estado feliz) ---
  const page = await openPage(browser)
  await loginTutor(page)
  await named(page, 'button', 'Banho e Tosa').first().waitFor({ timeout: 15000 })

  const search = await inspect(named(page, 'button', 'Buscar um serviço'), readStyle)
  const searchBorder = await inspect(named(page, 'button', 'Buscar um serviço'), el => getComputedStyle(el).borderTopColor)
  check('v1.1 campo de busca branco com borda border.control sobre o canvas', Boolean(search) && search.background === WHITE && searchBorder === BORDER_CONTROL && search.radius === '10px', JSON.stringify({ search, searchBorder }))
  check('H-01 marca aparece uma vez no topo, com saudação Olá', await countVisible(page.getByText(APP_NAME, { exact: true })) === 1 && await countVisible(page.getByText(/^Olá, /)) === 1)

  const display = await inspect(page.getByRole('heading', { name: /^Cuidado para o seu pet/ }), el => ({ family: getComputedStyle(el).fontFamily, color: getComputedStyle(el).color, size: getComputedStyle(el).fontSize }))
  check('v1.1 título display em Nunito 800 e text.primary', Boolean(display) && /Nunito-ExtraBold/.test(display.family) && display.color === TEXT_PRIMARY, JSON.stringify(display))

  const hero = named(page, 'button', 'Explorar profissionais')
  const heroStyle = await inspect(hero, readStyle)
  check('v1.1 destaque teal (support.default) com raio 12', Boolean(heroStyle) && heroStyle.background === SUPPORT && heroStyle.radius === '12px', JSON.stringify(heroStyle))
  check('CMP-04 ilustração em bloco dentro do hero', (await visible(hero.getByTestId('artwork-poodle'))) !== null)
  const heroTitle = await inspect(hero.getByText(/^Banho e tosa no conforto de/), readStyle)
  check('v1.1 título do destaque branco com contraste 4,5:1 ou mais', Boolean(heroTitle) && heroTitle.color === WHITE && ratio(heroTitle.color, SUPPORT) >= 4.5, heroTitle ? `${ratio(heroTitle.color, SUPPORT).toFixed(2)}:1` : 'ausente')
  const explore = await inspect(hero.getByText('Explorar', { exact: true }), readStyle)
  check('v1.1 ação "Explorar" em chip branco com texto support.strong 4,5:1 ou mais', Boolean(explore) && explore.effective === WHITE && ratio(explore.color, WHITE) >= 4.5, JSON.stringify(explore))

  const section = await inspect(named(page, 'heading', 'Categorias'), readStyle)
  check('v1.1 título Categorias em text.primary sobre canvas', Boolean(section) && section.color === TEXT_PRIMARY && section.effective === CANVAS, JSON.stringify(section))

  const tileStyle = await inspect(named(page, 'button', 'Banho e Tosa'), readStyle)
  check('v1.1 cartão de categoria branco com raio 12 e borda 1', Boolean(tileStyle) && tileStyle.background === WHITE && tileStyle.radius === '12px' && tileStyle.borderWidth === '1px', JSON.stringify(tileStyle))
  check('v1.1 sem rolagem horizontal em 390', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await shot(page, 'inicio-390')
  const desktop = await openPage(browser, { viewport: 'desktop' })
  await loginTutor(desktop)
  await named(desktop, 'button', 'Banho e Tosa').first().waitFor({ timeout: 15000 })
  check('AC-07 sem rolagem horizontal no desktop', await desktop.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await shot(desktop, 'inicio-desktop')
  await desktop.context().close()

  // --- Carregando categorias (estado de espera) ---
  const loading = await openPage(browser)
  await gateRoute(loading, '**/api/v1/categories', { delayMs: 2500 })
  await loginTutor(loading)
  await loading.getByLabel('Carregando categorias').first().waitFor({ timeout: 10000 })
  check('AC-08 carregamento de categorias com indicador rotulado', (await visible(loading.getByLabel('Carregando categorias'))) !== null)
  check('AC-08 busca segue disponível enquanto carrega', await isEnabledVisible(named(loading, 'button', 'Buscar um serviço')))
  await shot(loading, 'inicio-carregando')

  // --- Erro ao carregar categorias (estado de erro com texto e ação) ---
  const failing = await openPage(browser)
  await gateRoute(failing, '**/api/v1/categories', { fail: true })
  await loginTutor(failing)
  const message = failing.getByText('Não foi possível carregar as categorias.', { exact: true })
  await message.first().waitFor({ timeout: 15000 })
  check('AC-08 erro de categorias com texto explicativo', (await visible(message)) !== null)
  const errorTitle = await inspect(failing.getByText('Algo deu errado', { exact: true }), readStyle)
  check('AC-08 título do erro em feedback.error v1.1 com texto', Boolean(errorTitle) && errorTitle.color === ERROR, JSON.stringify(errorTitle))
  check('AC-08 ação Tentar novamente disponível no erro', await isEnabledVisible(named(failing, 'button', 'Tentar novamente')))
  check('AC-08 busca segue disponível no erro', await isEnabledVisible(named(failing, 'button', 'Buscar um serviço')))
  await shot(failing, 'inicio-erro')

  // --- Sem categorias (estado vazio com texto) ---
  const empty = await openPage(browser)
  await empty.route('**/api/v1/categories', async route => {
    const response = await route.fetch()
    const json = await response.json()
    json.data = []
    await route.fulfill({ response, json })
  })
  await loginTutor(empty)
  await empty.getByText('Nenhuma categoria', { exact: true }).first().waitFor({ timeout: 15000 })
  check('AC-08 estado vazio com título e descrição', (await visible(empty.getByText('Os serviços disponíveis aparecerão aqui.', { exact: true }))) !== null)
  await shot(empty, 'inicio-vazio')

  // --- Navegação preservada (plano 028): categoria abre a busca já filtrada; hero abre a busca ---
  await named(page, 'button', 'Banho e Tosa').first().click()
  await page.getByRole('button', { name: 'Filtros, 2 aplicados', exact: true }).waitFor({ timeout: 15000 })
  await openCoverageFilters(page)
  // Plano 056 (SRCH-04): a modalidade fica numa linha da folha que abre as opções.
  await page.getByTestId('search-filter-sheet').getByRole('button', { name: /^Modalidade:/ }).click()
  await page.getByRole('radio', { name: 'Banho e Tosa, selecionado', exact: true }).first().waitFor({ timeout: 15000 })
  check('AC-13 categoria abre a busca já filtrada pela modalidade', (await visible(page.getByRole('radio', { name: 'Banho e Tosa, selecionado', exact: true }))) !== null)

  const heroPage = await openPage(browser)
  await loginTutor(heroPage)
  await named(heroPage, 'button', 'Explorar profissionais').first().click()
  await heroPage.getByRole('button', { name: 'Filtros, 1 aplicado', exact: true }).waitFor({ timeout: 15000 })
  await openCoverageFilters(heroPage)
  await heroPage.getByRole('radio', { name: 'Banho', exact: true }).first().waitFor({ timeout: 15000 })
  check('AC-13 hero abre a busca de profissionais', (await visible(heroPage.getByRole('radio', { name: 'Banho', exact: true }))) !== null)
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
