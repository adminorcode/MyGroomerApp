import { APP_NAME, applySearchFilters, evidenceFile, fillServiceAddress, launchBrowser, openCoverageFilters, loginProfessional, loginTutor, openAccount, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Navegação principal e barra de marca (D-NAV-01..04, parte 1 — decisões de 03/12/2026).
// O topo global com avatar saiu: a marca só aparece nas raízes das abas e, a partir de 768 px,
// as abas viram coluna lateral (papel tablist/tab, mesmos nomes).
const plan = process.env.E2E_EVIDENCE_PLAN || '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/authenticated-header.mjs',
  evidence: evidenceFile(plan, 'authenticated-header.log'),
})
const { check } = run
const shot = (page, planDir, name) => saveScreenshot(page, evidenceFile(planDir, `ui-review/${name}.png`))
const TUTOR_PLAN = '056-telas-tutor-v11'
const PRO_PLAN = '057-telas-profissional-v11'
const NARROW = { width: 390, height: 844 }
const WIDE = { width: 1280, height: 800 }
/** Barra de marca mede 64 (48 + 2 × 8). Uma tela empilhada que somasse o topo antigo começaria abaixo disso. */
const BRAND_BAR_HEIGHT = 64

const channel = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (foreground, background) => {
  const values = [luminance(channel(foreground)), luminance(channel(background))].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}
async function enclosingBackground(locator) {
  return locator.evaluate(el => {
    for (let node = el; node; node = node.parentElement) {
      const background = getComputedStyle(node).backgroundColor
      if (background !== 'rgba(0, 0, 0, 0)') return background
    }
    return ''
  })
}

async function visibleCount(locator) {
  let count = 0
  for (let index = 0; index < await locator.count(); index += 1) {
    if (await locator.nth(index).isVisible()) count += 1
  }
  return count
}

async function firstVisible(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    if (await locator.nth(index).isVisible()) return locator.nth(index)
  }
  return locator.first()
}

/**
 * Barras de marca da tela em foco. Abas e cartões inativos continuam montados com `aria-hidden`;
 * só conta a barra exposta (fora de ancestral aria-hidden, com tamanho).
 */
const exposedBrandBars = page => page.evaluate(() => [...document.querySelectorAll('[data-testid="brand-bar"]')]
  .filter(el => {
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0 && !el.closest('[aria-hidden="true"]')
  })
  .map(el => {
    const rect = el.getBoundingClientRect()
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
  }))
const brandBars = async page => (await exposedBrandBars(page)).length
const avatar = page => visibleCount(page.getByRole('button', { name: 'Abrir perfil', exact: true }))

/** Nomes das abas visíveis, na ordem, dentro do tablist visível. */
async function visibleTabs(page) {
  const list = await firstVisible(page.getByRole('tablist'))
  const tabs = list.getByRole('tab')
  const names = []
  for (let index = 0; index < await tabs.count(); index += 1) {
    const tab = tabs.nth(index)
    if (await tab.isVisible()) names.push(await tab.getAttribute('aria-label') ?? (await tab.innerText()).trim())
  }
  return names
}

async function tab(page, name) {
  return firstVisible(page.getByRole('tab', { name, exact: true }))
}

async function selected(page, name) {
  return (await (await tab(page, name)).getAttribute('aria-selected')) === 'true'
}

async function noHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)
}

async function box(locator) {
  return (await firstVisible(locator)).boundingBox()
}

async function brandBarBox(page) {
  return (await exposedBrandBars(page))[0] ?? null
}

/** Topo do primeiro título visível da tela em foco (critério de inset: nada de espaço duplicado). */
async function firstHeadingTop(page) {
  const heading = await firstVisible(page.getByRole('heading'))
  const rect = await heading.boundingBox()
  return rect ? Math.round(rect.y) : -1
}

async function sideBar(page) {
  return page.getByTestId('side-tab-bar').filter({ visible: true })
}

/** Coluna lateral: visível, marca no topo, abas dentro dela, Conta no pé; barra inferior ausente; sem sobreposição. */
async function checkWide(page, id, role, expectedTabs, contentLocator) {
  const side = await sideBar(page)
  const sideVisible = await side.count() === 1
  const sideBox = sideVisible ? await side.boundingBox() : null
  const mark = sideVisible ? await side.getByTestId('brand-mark').boundingBox() : null
  const names = await visibleTabs(page)
  const account = await box(page.getByRole('tab', { name: 'Conta', exact: true }))
  const first = await box(page.getByRole('tab', { name: expectedTabs[0], exact: true }))
  const content = contentLocator ? await box(contentLocator) : null
  const tabsInside = names.length > 0 && sideBox && first && account
    && first.x + first.width <= sideBox.x + sideBox.width + 1 && account.x + account.width <= sideBox.x + sideBox.width + 1
  check(`${id} ${role} em ${page.viewportSize().width}: coluna lateral visível com a marca no topo`, sideVisible && !!mark && mark.y < first.y && mark.y < 80, JSON.stringify({ sideBox, mark }))
  check(`${id} ${role} em ${page.viewportSize().width}: mesmas abas na ordem, dentro da coluna`, JSON.stringify(names) === JSON.stringify(expectedTabs) && !!tabsInside, names.join(', '))
  check(`${id} ${role} em ${page.viewportSize().width}: Conta no pé da coluna`, !!account && account.y + account.height >= page.viewportSize().height - 96 && names.at(-1) === 'Conta', JSON.stringify(account))
  check(`${id} ${role} em ${page.viewportSize().width}: barra inferior ausente e sem barra de marca no topo`, await visibleCount(page.getByRole('tablist')) === 1 && await brandBars(page) === 0)
  check(`${id} ${role} em ${page.viewportSize().width}: conteúdo não fica sob a coluna e sem rolagem horizontal`, await noHorizontalScroll(page) && (!content || !sideBox || content.x >= sideBox.x + sideBox.width - 1), JSON.stringify({ content, sideBox }))
}

/** Telas estreitas: barra inferior com as abas, sem coluna lateral. */
async function checkNarrow(page, id, role, expectedTabs) {
  await page.getByRole('tab', { name: expectedTabs.at(-1), exact: true }).first().waitFor({ timeout: 15000 })
  const names = await visibleTabs(page)
  const list = await box(page.getByRole('tablist'))
  check(`${id} ${role} em ${page.viewportSize().width}: abas na barra inferior, na ordem`, JSON.stringify(names) === JSON.stringify(expectedTabs) && !!list && list.y + list.height >= page.viewportSize().height - 24, `${names.join(', ')} ${JSON.stringify(list)}`)
  check(`${id} ${role} em ${page.viewportSize().width}: sem coluna lateral e sem rolagem horizontal`, await (await sideBar(page)).count() === 0 && await noHorizontalScroll(page))
}

let browser
try {
  browser = await launchBrowser()

  // ---------- Sem sessão ----------
  const loggedOut = await openPage(browser)
  await openLogin(loggedOut)
  check('NAV-03 login não mostra avatar, abas nem barra de marca', await avatar(loggedOut) === 0 && await visibleCount(loggedOut.getByRole('tab')) === 0 && await brandBars(loggedOut) === 0)
  check('H-09 o aviso de ambiente de teste não aparece', await loggedOut.getByText('Ambiente de teste local', { exact: false }).count() === 0)
  await loggedOut.close()

  // ---------- Tutor, 390 ----------
  const TUTOR_TABS = ['Início', 'Agendamentos', 'Mensagens', 'Conta']
  const tutor = await openPage(browser)
  await loginTutor(tutor)
  await checkNarrow(tutor, 'NAV-01', 'tutor', TUTOR_TABS)
  check('NAV-03 tutor sem avatar no topo', await avatar(tutor) === 0)
  check('BRAND-01 Início mostra uma barra de marca', await brandBars(tutor) === 1 && await visibleCount(tutor.getByText(APP_NAME, { exact: true })) === 1)
  const brand = await firstVisible(tutor.getByTestId('brand-bar'))
  const brandStyle = await brand.evaluate(el => getComputedStyle(el).backgroundColor)
  const brandText = await (await firstVisible(tutor.getByText(APP_NAME, { exact: true }))).evaluate(el => getComputedStyle(el).color)
  check('BRAND-01 barra em surface.canvas com a marca em text.primary', brandStyle === color.surface.canvas && brandText === color.text.primary, `${brandStyle} ${brandText}`)
  const homeBar = await brandBarBox(tutor)
  check('BRAND-01 barra de marca encosta no topo (inset já tratado uma vez)', !!homeBar && Math.round(homeBar.y) === 0 && Math.round(homeBar.height) <= BRAND_BAR_HEIGHT + 1, JSON.stringify(homeBar))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-inicio-390')

  for (const name of ['Agendamentos', 'Mensagens', 'Conta', 'Início']) {
    await (await tab(tutor, name)).click()
    await tutor.waitForTimeout(300)
    const bar = await brandBarBox(tutor)
    check(`BRAND-01 tutor: ${name} mostra a barra no mesmo lugar (sem deslocar ao trocar de aba)`, await selected(tutor, name) && await brandBars(tutor) === 1 && !!bar && !!homeBar && bar.y === homeBar.y && bar.height === homeBar.height, JSON.stringify(bar))
    if (name === 'Conta') {
      check('NAV-01 a aba Conta abre a pilha de perfil', await tutor.getByRole('button', { name: 'Meus pets', exact: true }).isVisible())
      await shot(tutor, TUTOR_PLAN, 'nav-tutor-conta-390')
    }
  }

  // Empilhadas do tutor: busca, perfil do profissional, agendar. O helper grava um endereço padrão
  // (a busca só lista profissionais com endereço), recarrega e abre a busca.
  await fillServiceAddress(tutor, 'Avenida Paulista, São Paulo')
  await tutor.getByRole('button', { name: 'Voltar', exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('BRAND-02 TutorSearch sem barra de marca', await brandBars(tutor) === 0)
  const searchTop = await firstHeadingTop(tutor)
  check('BRAND-03 TutorSearch começa no topo, sem espaço duplicado', searchTop >= 0 && searchTop < BRAND_BAR_HEIGHT, String(searchTop))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-busca-390')
  // H-04/H-05 (busca nova, SRCH-01): título em text.primary com contraste, Voltar com alvo de 44, Filtros abre a folha.
  const searchHeading = await firstVisible(tutor.getByRole('heading', { name: 'Quem atende', exact: true }))
  const headingColor = await searchHeading.evaluate(el => getComputedStyle(el).color)
  const headingBand = await enclosingBackground(searchHeading)
  check('H-04 título da busca em text.primary, contraste >= 4,5', headingColor === color.text.primary && contrast(headingColor, headingBand) >= 4.5, `${headingColor} ${headingBand}`)
  const backBox = await box(tutor.getByRole('button', { name: 'Voltar', exact: true }))
  check('H-04 Voltar da busca com alvo de pelo menos 44', !!backBox && backBox.width >= 44 && backBox.height >= 44, JSON.stringify(backBox))
  await openCoverageFilters(tutor)
  check('H-05 Filtros abre a folha com a lista de serviços', await tutor.getByRole('radiogroup', { name: 'Serviço' }).filter({ visible: true }).count() === 1)
  await applySearchFilters(tutor)
  const card = tutor.getByTestId('groomer-search-card').filter({ visible: true }).first()
  const hasCard = await card.waitFor({ timeout: 20000 }).then(() => true, () => false)
  check('BRAND-02 busca lista um profissional para abrir o perfil', hasCard)
  if (hasCard) {
    await card.click()
    await tutor.getByRole('button', { name: 'Agendar serviço', exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
    check('BRAND-02 GroomerProfile sem barra de marca', await brandBars(tutor) === 0)
    await shot(tutor, TUTOR_PLAN, 'nav-tutor-perfil-profissional-390')
    await tutor.getByRole('radio', { name: /^Banho, A partir de/ }).filter({ visible: true }).first().click()
    await tutor.getByRole('button', { name: 'Agendar serviço', exact: true }).filter({ visible: true }).first().click()
    await tutor.waitForTimeout(1500)
    check('BRAND-02 BookService sem barra de marca', await brandBars(tutor) === 0)
    const bookTop = await firstHeadingTop(tutor)
    check('BRAND-03 BookService começa no topo, sem espaço duplicado', bookTop >= 0 && bookTop < BRAND_BAR_HEIGHT, String(bookTop))
    await shot(tutor, TUTOR_PLAN, 'nav-tutor-agendar-390')
  }
  await (await tab(tutor, 'Início')).click()
  await (await tab(tutor, 'Início')).click()
  await tutor.getByRole('button', { name: 'Buscar um serviço' }).waitFor({ timeout: 15000 })
  const backBar = await brandBarBox(tutor)
  check('BRAND-01 voltar à raiz do Início devolve a barra no mesmo lugar', !!backBar && !!homeBar && backBar.y === homeBar.y && await brandBars(tutor) === 1)

  // Conta → Meus pets → Cadastrar pet; Endereços → Cadastrar endereço.
  await openAccount(tutor)
  await tutor.getByRole('button', { name: 'Meus pets', exact: true }).click()
  await (await firstVisible(tutor.getByRole('button', { name: 'Cadastrar pet', exact: true }))).waitFor({ timeout: 15000 })
  check('BRAND-02 Meus pets (empilhada) sem barra de marca', await brandBars(tutor) === 0)
  await (await firstVisible(tutor.getByRole('button', { name: 'Cadastrar pet', exact: true }))).click()
  await tutor.getByTestId('pet-form-save').filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('BRAND-02 PetForm sem barra de marca', await brandBars(tutor) === 0)
  const petTop = await firstHeadingTop(tutor)
  check('BRAND-03 PetForm começa no topo, sem espaço duplicado', petTop >= 0 && petTop < BRAND_BAR_HEIGHT, String(petTop))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-pet-form-390')
  await (await tab(tutor, 'Conta')).click()
  await (await tab(tutor, 'Conta')).click()
  await tutor.getByRole('button', { name: 'Endereços', exact: true }).filter({ visible: true }).first().click()
  await (await firstVisible(tutor.getByRole('button', { name: 'Cadastrar endereço', exact: true }))).waitFor({ timeout: 15000 })
  await (await firstVisible(tutor.getByRole('button', { name: 'Cadastrar endereço', exact: true }))).click()
  await tutor.getByRole('combobox', { name: 'Endereço', exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('BRAND-02 AddressForm sem barra de marca', await brandBars(tutor) === 0)
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-endereco-form-390')
  await (await tab(tutor, 'Conta')).click()
  await (await tab(tutor, 'Conta')).click()

  // Chat (pilha raiz, acima das abas).
  await (await tab(tutor, 'Mensagens')).click()
  await (await firstVisible(tutor.getByRole('button', { name: 'Conversa com Groomer de Teste', exact: true }))).click()
  await tutor.getByRole('heading', { name: 'Groomer de Teste', exact: true }).filter({ visible: true }).first().waitFor()
  check('BRAND-02 Chat sem barra de marca e sem avatar', await brandBars(tutor) === 0 && await avatar(tutor) === 0)
  const chatTop = await firstHeadingTop(tutor)
  check('BRAND-03 Chat começa no topo, sem espaço duplicado', chatTop >= 0 && chatTop < BRAND_BAR_HEIGHT, String(chatTop))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-chat-390')
  await (await firstVisible(tutor.getByRole('button', { name: 'Voltar', exact: true }))).click()
  await tutor.getByRole('button', { name: 'Conversa com Groomer de Teste', exact: true }).filter({ visible: true }).first().waitFor()
  check('BRAND-01 voltar do Chat devolve Conversas com a barra', await brandBars(tutor) === 1)

  // ---------- Tutor, 1280 × 800 ----------
  await tutor.setViewportSize(WIDE)
  await (await tab(tutor, 'Início')).click()
  await tutor.getByRole('button', { name: 'Buscar um serviço' }).waitFor()
  await checkWide(tutor, 'NAV-04', 'tutor', TUTOR_TABS, tutor.getByRole('button', { name: 'Buscar um serviço' }))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-inicio-1280')
  for (const name of ['Agendamentos', 'Mensagens', 'Conta']) {
    await (await tab(tutor, name)).click()
    await tutor.waitForTimeout(300)
    check(`NAV-04 tutor em 1280: ${name} navega pela coluna`, await selected(tutor, name) && await (await sideBar(tutor)).count() === 1)
  }
  check('NAV-04 tutor em 1280: Conta abre a pilha de perfil', await tutor.getByRole('button', { name: 'Meus pets', exact: true }).isVisible())
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-conta-1280')
  await (await tab(tutor, 'Início')).click()
  await tutor.getByRole('button', { name: 'Buscar um serviço' }).click()
  await tutor.getByRole('button', { name: 'Voltar', exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('NAV-04 tutor em 1280: tela empilhada mantém a coluna e não tem barra de marca', await (await sideBar(tutor)).count() === 1 && await brandBars(tutor) === 0 && await noHorizontalScroll(tutor))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-busca-1280')
  // H-02: a busca empilhada preserva o texto ao trocar de aba e voltar.
  const query = await firstVisible(tutor.getByRole('textbox', { name: /Profissional/ }))
  await query.fill('Banho')
  await (await tab(tutor, 'Conta')).click()
  await (await tab(tutor, 'Início')).click()
  check('H-02 a busca preserva o texto ao voltar de outra aba', await query.inputValue() === 'Banho', await query.inputValue())
  // H-03: em 320 a linha de endereço da busca segue visível, sem rolagem horizontal.
  await tutor.setViewportSize({ width: 320, height: 700 })
  await tutor.getByTestId('search-address').filter({ visible: true }).first().waitFor({ timeout: 10000 })
  check('H-03 linha de endereço da busca visível em 320, sem rolagem horizontal', await tutor.getByTestId('search-address').filter({ visible: true }).count() >= 1 && await noHorizontalScroll(tutor))
  const labels320 = await tutor.getByRole('tab').evaluateAll((nodes, names) => nodes
    .filter(node => names.includes(node.getAttribute('aria-label') ?? '') && node.getClientRects().length > 0 && !node.closest('[aria-hidden="true"]'))
    .map(node => {
      const label = [...node.querySelectorAll('div, span')].find(el => el.children.length === 0 && (el.textContent ?? '').trim())
      return { name: (label?.textContent ?? '').trim(), fits: label ? label.scrollWidth <= label.clientWidth + 1 : false }
    }), TUTOR_TABS)
  check('NAV-01 em 320 os quatro rótulos do tutor cabem sem reticências', labels320.length === 4 && labels320.every(item => item.fits), JSON.stringify(labels320))
  await shot(tutor, TUTOR_PLAN, 'nav-tutor-busca-320')
  await tutor.setViewportSize(WIDE)
  await (await tab(tutor, 'Início')).click()
  await (await tab(tutor, 'Início')).click()
  await tutor.setViewportSize(NARROW)
  await tutor.getByRole('button', { name: 'Buscar um serviço' }).waitFor()
  await checkNarrow(tutor, 'NAV-04', 'tutor de volta a 390', TUTOR_TABS)
  check('NAV-04 tutor de volta a 390: a barra de marca volta ao topo', await brandBars(tutor) === 1)

  await openAccount(tutor)
  tutor.once('dialog', dialog => dialog.accept())
  await (await firstVisible(tutor.getByRole('button', { name: 'Sair', exact: true }))).click()
  await tutor.getByRole('button', { name: 'Entrar', exact: true }).waitFor()
  check('NAV-03 sair remove abas e barra de marca', await visibleCount(tutor.getByRole('tab')) === 0 && await brandBars(tutor) === 0)
  await tutor.close()

  // ---------- Profissional, 390 ----------
  const PRO_TABS = ['Agenda', 'Solicitações', 'Serviços', 'Mensagens', 'Conta']
  const professional = await openPage(browser)
  await loginProfessional(professional)
  await checkNarrow(professional, 'NAV-02', 'profissional', PRO_TABS)
  check('NAV-02 profissional sem aba Rendimentos', await visibleCount(professional.getByRole('tab', { name: 'Rendimentos', exact: true })) === 0)
  check('NAV-03 profissional sem avatar no topo', await avatar(professional) === 0)
  const agendaBar = await brandBarBox(professional)
  check('BRAND-01 Agenda mostra a barra de marca', await brandBars(professional) === 1 && !!agendaBar && Math.round(agendaBar.y) === 0)
  await shot(professional, PRO_PLAN, 'nav-pro-agenda-390')
  for (const name of ['Solicitações', 'Serviços', 'Mensagens', 'Conta', 'Agenda']) {
    await (await tab(professional, name)).click()
    // Serviços decide entre aba pronta e configuração; a barra tem de estar lá já no carregamento.
    await professional.waitForTimeout(name === 'Serviços' ? 1500 : 300)
    const bar = await brandBarBox(professional)
    check(`BRAND-01 profissional: ${name} mostra a barra no mesmo lugar`, await selected(professional, name) && await brandBars(professional) === 1 && !!bar && !!agendaBar && bar.y === agendaBar.y, JSON.stringify(bar))
    if (name === 'Serviços') await shot(professional, PRO_PLAN, 'nav-pro-servicos-390')
    if (name === 'Conta') {
      check('NAV-02 a aba Conta abre a pilha de perfil', await professional.getByRole('button', { name: 'Perfil público', exact: true }).isVisible())
      await shot(professional, PRO_PLAN, 'nav-pro-conta-390')
    }
  }

  // Empilhadas do profissional: ficha da solicitação, Rendimentos, área de atendimento.
  await (await tab(professional, 'Solicitações')).click()
  const request = professional.getByRole('button', { name: /^Abrir ficha de / }).filter({ visible: true }).first()
  const hasRequest = await request.waitFor({ timeout: 15000 }).then(() => true, () => false)
  check('BRAND-02 há solicitação para abrir a ficha', hasRequest)
  if (hasRequest) {
    await request.click()
    await professional.getByRole('button', { name: 'Voltar', exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
    check('BRAND-02 ProviderRequestProfile sem barra de marca', await brandBars(professional) === 0)
    const requestTop = await firstHeadingTop(professional)
    check('BRAND-03 ProviderRequestProfile começa no topo, sem espaço duplicado', requestTop >= 0 && requestTop < BRAND_BAR_HEIGHT, String(requestTop))
    await shot(professional, PRO_PLAN, 'nav-pro-ficha-390')
    await (await tab(professional, 'Solicitações')).click()
  }

  await openAccount(professional)
  const earningsRow = professional.getByTestId('profile-earnings-row').filter({ visible: true }).first()
  await earningsRow.waitFor({ timeout: 15000 })
  await professional.getByRole('button', { name: /^Rendimentos, total recebido R\$/ }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('EARN-01 Conta tem a linha Rendimentos com o total recebido', await professional.getByRole('button', { name: /^Rendimentos, total recebido R\$/ }).filter({ visible: true }).count() === 1)
  await earningsRow.click()
  await professional.getByTestId('earnings-summary').filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('BRAND-02 Earnings sem barra de marca', await brandBars(professional) === 0)
  const earningsTop = await firstHeadingTop(professional)
  check('BRAND-03 Earnings começa no topo, sem espaço duplicado', earningsTop >= 0 && earningsTop < BRAND_BAR_HEIGHT, String(earningsTop))
  await shot(professional, PRO_PLAN, 'nav-pro-rendimentos-390')
  await (await firstVisible(professional.getByRole('button', { name: 'Voltar', exact: true }))).click()
  await earningsRow.waitFor({ timeout: 15000 })
  check('EARN-01 voltar de Rendimentos retorna à Conta', await selected(professional, 'Conta') && await brandBars(professional) === 1)

  await professional.getByRole('button', { name: 'Perfil público', exact: true }).filter({ visible: true }).first().click()
  await professional.getByRole('button', { name: 'Editar área', exact: true }).filter({ visible: true }).first().click()
  await professional.waitForTimeout(1500)
  check('BRAND-02 ServiceLocation sem barra de marca', await brandBars(professional) === 0)
  const locationTop = await firstHeadingTop(professional)
  check('BRAND-03 ServiceLocation começa no topo, sem espaço duplicado', locationTop >= 0 && locationTop < BRAND_BAR_HEIGHT, String(locationTop))
  await shot(professional, PRO_PLAN, 'nav-pro-area-390')
  await (await tab(professional, 'Conta')).click()
  await (await tab(professional, 'Conta')).click()

  await (await tab(professional, 'Mensagens')).click()
  await (await firstVisible(professional.getByRole('button', { name: 'Conversa com Tutor de Teste', exact: true }))).click()
  await professional.getByRole('heading', { name: 'Tutor de Teste', exact: true }).filter({ visible: true }).first().waitFor()
  check('BRAND-02 Chat do profissional sem barra de marca', await brandBars(professional) === 0)
  await (await firstVisible(professional.getByRole('button', { name: 'Voltar', exact: true }))).click()

  // ---------- Profissional, 1280 × 800 ----------
  await professional.setViewportSize(WIDE)
  await (await tab(professional, 'Agenda')).click()
  await professional.waitForTimeout(500)
  await checkWide(professional, 'NAV-04', 'profissional', PRO_TABS, professional.getByRole('button', { name: 'Bloquear horário' }))
  await shot(professional, PRO_PLAN, 'nav-pro-agenda-1280')
  for (const name of ['Solicitações', 'Serviços', 'Mensagens', 'Conta']) {
    await (await tab(professional, name)).click()
    await professional.waitForTimeout(400)
    check(`NAV-04 profissional em 1280: ${name} navega pela coluna`, await selected(professional, name) && await (await sideBar(professional)).count() === 1 && await brandBars(professional) === 0)
  }
  await shot(professional, PRO_PLAN, 'nav-pro-conta-1280')
  await professional.getByTestId('profile-earnings-row').filter({ visible: true }).first().click()
  await professional.getByTestId('earnings-summary').filter({ visible: true }).first().waitFor({ timeout: 15000 })
  check('NAV-04 profissional em 1280: Rendimentos empilhada mantém a coluna', await (await sideBar(professional)).count() === 1 && await noHorizontalScroll(professional))
  await shot(professional, PRO_PLAN, 'nav-pro-rendimentos-1280')
  await (await firstVisible(professional.getByRole('button', { name: 'Voltar', exact: true }))).click()
  await professional.setViewportSize(NARROW)
  await professional.waitForTimeout(500)
  await checkNarrow(professional, 'NAV-04', 'profissional de volta a 390', PRO_TABS)
  await professional.close()
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
