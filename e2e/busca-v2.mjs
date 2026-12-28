// Plano 056 — busca "Quem atende" compactada (SRCH-01..09).
// Uso: E2E_SLOT=<n> node --import ./e2e/preload.mjs e2e/busca-v2.mjs
import { apiUrl, applySearchFilters, evidenceFile, fillServiceAddress, gateRoute, launchBrowser, loginTutor, openCoverageFilters, openPage, openSearchFilters, saveScreenshot, startRun } from './harness.mjs'
import { color, control, font } from './tokens.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '056-telas-tutor-v11'
const api = `${apiUrl}/api/v1`
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/busca-v2.mjs',
  evidence: evidenceFile(plan, 'busca-v2.log'),
})
const { check } = run
const shot = async (page, name) => {
  // Espera a animação da folha/diálogo (slide ou fade) terminar antes da captura.
  await page.waitForTimeout(600)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/busca-v2-${name}.png`))
}
const ADDRESS = 'Avenida Paulista, São Paulo'

async function apiJson(route, token, method = 'GET', payload) {
  const response = await fetch(api + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(`${method} ${route} ${response.status} ${JSON.stringify(body)}`)
  return body
}

// Caixa pintada (primeiro nó com borda) de um controle cuja área de toque é transparente.
async function paintedBox(locator) {
  return locator.evaluate(el => {
    const node = [el, ...el.querySelectorAll('*')].find(child => parseFloat(getComputedStyle(child).borderTopWidth) >= 1)
    if (!node) return null
    const cs = getComputedStyle(node)
    const label = [...node.querySelectorAll('*')].find(child => child.childElementCount === 0 && child.textContent.trim().length > 1)
    return { background: cs.backgroundColor, border: cs.borderTopColor, width: cs.borderTopWidth, family: label ? getComputedStyle(label).fontFamily : '' }
  })
}

const cards = page => page.getByRole('button', { name: /, ver perfil$/ })
const firstCard = page => page.getByTestId('groomer-search-card').filter({ visible: true }).first()
const header = page => page.getByTestId('search-results-header').filter({ visible: true }).first()
const filtersButton = page => page.getByTestId('search-filters-button').filter({ visible: true }).first()

async function mobileFlow(browser) {
  const gate = { fail: false, delayMs: 0 }
  const page = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(page, '**/api/v1/providers/coverage**', gate)
  await loginTutor(page)
  const chosen = await fillServiceAddress(page, ADDRESS)
  await cards(page).first().waitFor({ timeout: 20000 })

  // SRCH-01 — endereço em linha, sem campo, com "· Trocar".
  const address = page.getByTestId('search-address').filter({ visible: true }).first()
  const addressStyle = await address.evaluate(el => ({ border: getComputedStyle(el).borderTopWidth, background: getComputedStyle(el).backgroundColor, tag: el.tagName }))
  const titleBox = await page.getByRole('heading', { name: 'Quem atende', exact: true }).first().boundingBox()
  const addressBox = await address.boundingBox()
  check('SRCH-01 título "Quem atende" com voltar', await page.getByRole('button', { name: 'Voltar', exact: true }).first().isVisible() && Boolean(titleBox))
  check('SRCH-01 endereço logo abaixo do título, em uma linha de texto', (await address.innerText()).includes(chosen.split(',')[0]) && addressBox.y > titleBox.y && addressBox.y - (titleBox.y + titleBox.height) < 8 && addressBox.height <= 24, JSON.stringify({ titleBox, addressBox }))
  check('SRCH-01 endereço é texto, não campo (sem borda nem fundo)', addressStyle.border === '0px' && addressStyle.background === 'rgba(0, 0, 0, 0)' && await page.getByRole('textbox', { name: /Endereço/ }).count() === 0, JSON.stringify(addressStyle))
  check('SRCH-01 saem o rótulo "Endereço do atendimento" e o subtítulo', await page.getByText('Endereço do atendimento', { exact: true }).count() === 0 && await page.getByText('Profissionais que atendem no seu endereço', { exact: true }).count() === 0)
  const change = page.getByRole('button', { name: 'Trocar endereço', exact: true }).first()
  const changeBox = await change.boundingBox()
  check('SRCH-01 "· Trocar" na mesma linha do endereço, alvo ≥ 44 px', Math.abs((changeBox.y + changeBox.height / 2) - (addressBox.y + addressBox.height / 2)) < 6 && changeBox.height >= control.touch, JSON.stringify(changeBox))
  await change.click()
  check('SRCH-01 Trocar expande endereços salvos e "Usar minha localização"', await page.getByRole('button', { name: /Padrão, selecionado/ }).first().isVisible() && await page.getByRole('button', { name: 'Usar minha localização', exact: true }).first().isVisible())
  await page.getByRole('button', { name: 'Fechar troca de endereço', exact: true }).first().click()

  // SRCH-08 — topo do primeiro cartão em 390×844.
  const cardBox = await firstCard(page).boundingBox()
  check(`SRCH-08 topo do primeiro cartão ≤ 260 px em 390×844 (medido: ${Math.round(cardBox.y)} px)`, cardBox.y <= 260, `${Math.round(cardBox.y)} px`)

  // SRCH-02 — busca + Filtros 44 px na mesma linha.
  const field = page.getByRole('textbox', { name: 'Profissional, serviço ou tipo de atendimento' }).first()
  const fieldBox = await field.boundingBox()
  const filterBox = await filtersButton(page).boundingBox()
  // Plano 074 (AC-10): o tutor do seed só tem um cão, então a busca abre com "Cão". Desmarca para medir o estado sem filtro.
  check('074 AC-10 busca abre com Cão preenchido', await filtersButton(page).getAttribute('aria-label') === 'Filtros, 1 aplicado')
  await page.getByTestId('search-species-dog').click()
  await cards(page).first().waitFor({ timeout: 15000 })
  const filterIdle = await filtersButton(page).evaluate(el => ({ width: getComputedStyle(el).borderTopWidth, color: getComputedStyle(el).borderTopColor, label: el.getAttribute('aria-label') }))
  check('SRCH-02 campo e Filtros na mesma linha', Math.abs((fieldBox.y + fieldBox.height / 2) - (filterBox.y + filterBox.height / 2)) < 4 && filterBox.x > fieldBox.x + fieldBox.width - 1, JSON.stringify({ fieldBox, filterBox }))
  check('SRCH-02 Filtros com 44 px de altura', Math.round(filterBox.height) === control.md.height, `${filterBox.height}`)
  check('SRCH-02 sem filtro: "Filtros", borda 1 px border.subtle', filterIdle.label === 'Filtros' && filterIdle.width === '1px' && filterIdle.color === color.border.subtle, JSON.stringify(filterIdle))
  check('SRCH-04 pílulas Ordenar/Preço/Avaliação/Raio saem da tela', await page.getByRole('button', { name: /^(Ordenar|Preço|Avaliação|Raio)$/ }).count() === 0)
  await shot(page, '390')

  // SRCH-03 — chip "Hoje" primeiro, divisor e categorias; controla onlyToday.
  const today = page.getByRole('switch', { name: 'Disponíveis hoje', exact: true }).first()
  const all = page.getByRole('button', { name: /^Todos(, selecionado)?$/ }).first()
  check('SRCH-03 "Hoje" vem antes de Todos/categorias', (await today.boundingBox()).x < (await all.boundingBox()).x)
  check('SRCH-03 Switch "Ver apenas disponíveis hoje" saiu', await page.getByRole('switch', { name: 'Ver apenas disponíveis hoje' }).count() === 0)
  const idleToday = await paintedBox(today)
  check('SRCH-03 "Hoje" inativo: branco, borda 1 px', idleToday?.background === color.surface.default && idleToday?.width === '1px', JSON.stringify(idleToday))
  const before = await cards(page).count()
  await today.click()
  await page.waitForTimeout(400)
  const activeToday = await paintedBox(today)
  check('SRCH-03/F-11 "Hoje" ativo no padrão Apple: preenchido em text.primary, borda 1 px e texto semibold (não 800)', await today.getAttribute('aria-checked') === 'true' && activeToday?.background === color.text.primary && activeToday?.width === '1px' && activeToday?.family.includes(font.semibold), JSON.stringify(activeToday))
  const todayCards = await cards(page).count()
  const todayOk = todayCards === 0
    ? await page.getByText('Nenhum profissional encontrado', { exact: true }).first().isVisible()
    : (await page.getByText('Disponível hoje', { exact: true }).filter({ visible: true }).count()) >= todayCards
  check('SRCH-03 "Hoje" filtra a lista por disponibilidade hoje', todayOk, `${before} → ${todayCards}`)
  const filterActive = await filtersButton(page).evaluate(el => ({ width: getComputedStyle(el).borderTopWidth, color: getComputedStyle(el).borderTopColor, label: el.getAttribute('aria-label'), text: el.innerText }))
  check('SRCH-02 com filtro: borda 2 px text.primary, contador e rótulo "Filtros, 1 aplicado"', filterActive.width === '2px' && filterActive.color === color.text.primary && filterActive.label === 'Filtros, 1 aplicado' && /1/.test(filterActive.text), JSON.stringify(filterActive))
  await shot(page, 'hoje-390')
  await today.click()
  await cards(page).first().waitFor({ timeout: 15000 })

  // SRCH-05 — cabeçalho dos resultados e segmentado.
  const results = header(page)
  check('SRCH-05 "N profissionais" e ordenação ativa em caption', /^\d+ profissiona(l|is)/.test(await results.getByRole('heading').first().innerText()) && (await results.innerText()).includes('Relevância'))
  check('SRCH-05 a frase do raio saiu do cabeçalho', !/(raio|área) de cada um/i.test(await results.innerText()))
  const tablist = page.getByRole('tablist', { name: 'Como explorar' }).first()
  const pros = tablist.getByRole('tab', { name: 'Profissionais', exact: true })
  const svc = tablist.getByRole('tab', { name: 'Serviços', exact: true })
  const tablistBox = await tablist.boundingBox()
  check('SRCH-05 segmentado à direita do cabeçalho, compacto e com papel tab', await pros.getAttribute('aria-selected') === 'true' && tablistBox.x + tablistBox.width > 330 && tablistBox.width < 260 && tablistBox.height >= control.touch, JSON.stringify(tablistBox))

  // SRCH-04 — folha Filtros: seções, rascunho, contador, Limpar, fechar descarta.
  const sheet = await openSearchFilters(page)
  check('SRCH-04 folha abre como diálogo "Filtros"', await page.getByRole('dialog', { name: 'Filtros' }).count() >= 1)
  for (const section of ['Ordenar por', 'Distância', 'Preço', 'Avaliação']) {
    check(`SRCH-04 seção ${section}`, await sheet.getByRole('heading', { name: section, exact: true }).count() === 1)
  }
  const options = async (group) => sheet.getByRole('radiogroup', { name: group }).getByRole('radio').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label').replace(', selecionado', '')))
  check('SRCH-04 Ordenar por mantém as 5 opções', JSON.stringify(await options('Ordenar por')) === JSON.stringify(['Relevância', 'Mais próximos', 'Menor preço', 'Melhor avaliação', 'Disponíveis hoje']))
  check('SRCH-04 Distância mantém as 4 opções', JSON.stringify(await options('Limite de distância')) === JSON.stringify(['Até 2 km', 'Até 5 km', 'Até 10 km', 'Sem limite']))
  check('SRCH-04 Preço mantém as 4 faixas', JSON.stringify(await options('Faixas de preço')) === JSON.stringify(['Qualquer preço', 'até R$ 80', 'R$ 80–120', 'R$ 120+']))
  check('SRCH-04 Avaliação mantém as 4 notas e o switch', JSON.stringify(await options('Nota mínima')) === JSON.stringify(['Qualquer avaliação', '4,0+', '4,5+', '5,0']) && await sheet.getByRole('switch', { name: 'Somente com avaliações', exact: true }).count() === 1)
  check('SRCH-04 Tipo de profissional e Serviço como linhas', await sheet.getByRole('button', { name: /^Tipo de profissional:/ }).count() === 1 && await sheet.getByRole('button', { name: /^Serviço:/ }).count() === 1)
  const apply = sheet.getByRole('button', { name: /^Ver \d+ profissiona(l|is)$/ })
  await apply.waitFor()
  const total = Number((await apply.getAttribute('aria-label')).match(/\d+/)[0])
  check('SRCH-04 rodapé: Limpar (secondary) + "Ver N profissionais" com o N atual', await sheet.getByRole('button', { name: 'Limpar', exact: true }).isVisible() && total === await cards(page).count(), `${total}`)
  await shot(page, 'filtros-390')

  // Máscara de dinheiro no mín./máx. (digitação, colagem, inválido recusado com erro no campo).
  const minimum = sheet.getByRole('textbox', { name: 'Preço mínimo', exact: true })
  const maximum = sheet.getByRole('textbox', { name: 'Preço máximo', exact: true })
  await minimum.pressSequentially('12a3')
  check('SRCH-04 máscara: "12a3" vira "R$ 123"', await minimum.inputValue() === 'R$ 123', await minimum.inputValue())
  await minimum.fill('-1')
  check('SRCH-04 máscara: sinal negativo não entra', await minimum.inputValue() === 'R$ 1', await minimum.inputValue())
  await minimum.fill('R$ 80,50')
  check('SRCH-04 máscara: colar "R$ 80,50" não duplica o prefixo', await minimum.inputValue() === 'R$ 80,50', await minimum.inputValue())
  await minimum.fill('1234,567')
  check('SRCH-04 máscara: milhar com ponto e 2 centavos', await minimum.inputValue() === 'R$ 1.234,56', await minimum.inputValue())
  await minimum.fill('120')
  await maximum.fill('100')
  check('SRCH-04 faixa invertida: erro no campo e aplicar bloqueado', await sheet.getByText('O preço mínimo não pode ser maior que o máximo.', { exact: true }).count() === 1 && await maximum.getAttribute('aria-invalid') === 'true' && await sheet.getByRole('button', { name: /^Ver / }).isDisabled())
  await sheet.getByText('O preço mínimo não pode ser maior que o máximo.', { exact: true }).scrollIntoViewIfNeeded()
  await shot(page, 'filtros-preco-invalido-390')

  // Rascunho: escolher sem aplicar e fechar descarta.
  await sheet.getByRole('radio', { name: 'Mais próximos', exact: true }).click()
  await sheet.getByRole('button', { name: 'Fechar filtros', exact: true }).click()
  await sheet.waitFor({ state: 'hidden' })
  check('SRCH-04 fechar descarta o rascunho (lista e ordenação sem mudança)', (await header(page).innerText()).includes('Relevância') && await cards(page).count() === total && await filtersButton(page).getAttribute('aria-label') === 'Filtros')
  await openSearchFilters(page)
  check('SRCH-04 reabrir parte do aplicado (Relevância, preço vazio)', await sheet.getByRole('radio', { name: 'Relevância, selecionado', exact: true }).count() === 1 && await minimum.inputValue() === '')

  // Limpar zera o rascunho.
  await sheet.getByRole('radio', { name: 'Até 2 km', exact: true }).click()
  await sheet.getByRole('radio', { name: '4,5+', exact: true }).click()
  await sheet.getByRole('button', { name: 'Limpar', exact: true }).click()
  check('SRCH-04 Limpar zera o rascunho', await sheet.getByRole('radio', { name: 'Sem limite, selecionado', exact: true }).count() === 1 && await sheet.getByRole('radio', { name: 'Qualquer avaliação, selecionado', exact: true }).count() === 1)

  // Contagem do rascunho e Aplicar.
  await sheet.getByRole('radio', { name: 'Mais próximos', exact: true }).click()
  await sheet.getByRole('radio', { name: 'Até 10 km', exact: true }).click()
  const expected = Number((await apply.getAttribute('aria-label')).match(/\d+/)[0])
  check('SRCH-04 antes de aplicar a lista não muda', (await header(page).innerText()).includes('Relevância'))
  await applySearchFilters(page)
  const headingText = await header(page).getByRole('heading').first().innerText()
  check('SRCH-04 "Ver N profissionais" aplica e a lista mostra N', headingText.startsWith(`${expected} profissiona`) && (await header(page).innerText()).includes('Mais próximos'), `${expected} vs ${headingText}`)
  check('SRCH-02 com filtro da folha: "Filtros, 1 aplicado"', await filtersButton(page).getAttribute('aria-label') === 'Filtros, 1 aplicado')
  await shot(page, '390-filtro')

  // Serviço pela linha da folha (contagem do rascunho pela mesma API de cobertura).
  await openCoverageFilters(page)
  await sheet.getByRole('radio', { name: 'Banho', exact: true }).click()
  await sheet.getByRole('button', { name: /^Ver \d+ profissiona(l|is)$/ }).waitFor({ timeout: 15000 })
  const bathCount = Number((await apply.getAttribute('aria-label')).match(/\d+/)[0])
  await applySearchFilters(page)
  await page.waitForTimeout(500)
  check('SRCH-04 serviço escolhido na folha conta antes e aplica depois', (await header(page).getByRole('heading').first().innerText()).startsWith(`${bathCount} profissiona`) && await filtersButton(page).getAttribute('aria-label') === 'Filtros, 2 aplicados')

  // SRCH-07 — vazio com "Limpar filtros".
  await openSearchFilters(page)
  await minimum.fill('99999')
  await applySearchFilters(page)
  await page.getByText('Nenhum profissional encontrado', { exact: true }).first().waitFor({ timeout: 15000 })
  check('SRCH-07 vazio explica a área e oferece Limpar filtros', await page.getByText(/[Aa] área de cada um define quem aparece/).first().isVisible() && await page.getByRole('button', { name: 'Limpar filtros', exact: true }).first().isVisible())
  await shot(page, 'vazio')
  await page.getByRole('button', { name: 'Limpar filtros', exact: true }).first().click()
  await cards(page).first().waitFor({ timeout: 15000 })
  check('SRCH-07 Limpar filtros devolve a lista', await filtersButton(page).getAttribute('aria-label') === 'Filtros' && await cards(page).count() > 0)

  // SRCH-06 — cartão inteiro abre o perfil; favorito 44×44 não abre.
  const card = cards(page).first()
  const name = (await card.getAttribute('aria-label')).replace(/, ver perfil$/, '')
  check('SRCH-06 cartão com papel button e rótulo "<nome>, ver perfil"', Boolean(name) && await page.getByRole('button', { name: `${name}, ver perfil`, exact: true }).count() >= 1)
  check('SRCH-06 botão "Ver perfil" saiu do cartão', await page.getByRole('button', { name: /^Ver perfil/ }).count() === 0)
  const favorite = page.getByTestId('groomer-card-favorite').filter({ visible: true }).first()
  const favoriteBox = await favorite.boundingBox()
  const cardFrame = await firstCard(page).boundingBox()
  check('SRCH-06 favorito com alvo 44×44 dentro do cartão, à direita', favoriteBox.width >= control.touch && favoriteBox.height >= control.touch && favoriteBox.x + favoriteBox.width <= cardFrame.x + cardFrame.width && favoriteBox.x > cardFrame.x + cardFrame.width / 2, JSON.stringify(favoriteBox))
  const favoriteLabel = await favorite.getAttribute('aria-label')
  await favorite.click()
  await page.waitForTimeout(600)
  check('SRCH-06 favorito alterna sem abrir o perfil', await page.getByLabel(`Profissional ${name}`, { exact: true }).count() === 0 && await favorite.getAttribute('aria-label') !== favoriteLabel && await card.isVisible())
  await favorite.click()
  await page.waitForTimeout(400)
  check('SRCH-06 favorito restaurado', await favorite.getAttribute('aria-label') === favoriteLabel)
  await shot(page, 'cartao-390')
  // Toque no texto do cartão (não só no centro) abre o perfil.
  await page.getByText(name, { exact: true }).filter({ visible: true }).first().click({ force: true })
  await page.getByLabel(`Profissional ${name}`, { exact: true }).first().waitFor({ timeout: 20000 })
  check('SRCH-06 tocar no cartão abre o perfil', true)
  await page.goBack()
  await cards(page).first().waitFor({ timeout: 20000 })

  // SRCH-05 — aba Serviços pelo segmentado (mesmo estado `tab`).
  await page.getByRole('tab', { name: 'Serviços', exact: true }).first().click()
  const serviceCard = page.getByRole('button', { name: /, \d+ profissiona(l|is), a partir de / }).first()
  await serviceCard.waitFor({ timeout: 15000 })
  check('SRCH-05 Serviços lista serviços com o mesmo estado', await page.getByRole('tab', { name: 'Serviços', exact: true }).first().getAttribute('aria-selected') === 'true' && /serviço/.test(await header(page).innerText()))
  await shot(page, 'servicos-390')
  await serviceCard.click()
  await cards(page).first().waitFor({ timeout: 15000 })
  check('SRCH-07 serviço aberto mostra quem atende e volta', await page.getByRole('button', { name: 'Voltar aos serviços', exact: true }).first().isVisible())
  await page.getByRole('tab', { name: 'Profissionais', exact: true }).first().click()
  await cards(page).first().waitFor({ timeout: 15000 })

  // SRCH-07 — carregando e erro com nova tentativa.
  gate.delayMs = 2500
  const query = page.getByRole('textbox', { name: 'Profissional, serviço ou tipo de atendimento' }).first()
  await query.fill('Groomer')
  await page.getByText('Buscando profissionais', { exact: true }).first().waitFor({ timeout: 5000 })
  check('SRCH-07 carregando com indicador e texto', await page.getByLabel('Buscando profissionais', { exact: true }).first().isVisible())
  await shot(page, 'carregando')
  gate.delayMs = 0
  await page.getByText('Buscando profissionais', { exact: true }).first().waitFor({ state: 'hidden', timeout: 15000 })
  gate.fail = true
  await query.fill('Groo')
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).first().waitFor({ timeout: 15000 })
  check('SRCH-07 erro com nova tentativa', await page.getByRole('button', { name: 'Tentar novamente', exact: true }).first().isVisible())
  await shot(page, 'erro')
  gate.fail = false
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).first().click()
  await cards(page).first().waitFor({ timeout: 15000 })
  check('SRCH-07 nova tentativa recupera a lista', await cards(page).count() > 0)
  await page.context().close()
}

async function desktopFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light', locale: 'pt-BR' })
  const page = await context.newPage()
  await loginTutor(page)
  await page.getByRole('button', { name: 'Buscar um serviço' }).first().click()
  await cards(page).first().waitFor({ timeout: 20000 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('SRCH-09 desktop 1280 sem rolagem horizontal', overflow <= 0, `${overflow}`)
  await shot(page, '1280')
  const sheet = await openSearchFilters(page)
  const box = await sheet.boundingBox()
  check('SRCH-04 em ≥ 768 a folha abre como diálogo centralizado', Math.abs(box.x + box.width / 2 - 640) < 4 && box.width <= 560 && box.y > 0 && box.y + box.height < 900, JSON.stringify(box))
  await shot(page, 'filtros-1280')
  await sheet.getByRole('radio', { name: 'Até 10 km', exact: true }).click()
  await applySearchFilters(page)
  check('SRCH-09 com filtro em 1280: contador e sem rolagem horizontal', await filtersButton(page).getAttribute('aria-label') === 'Filtros, 2 aplicados' && await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
  await shot(page, '1280-filtro')
  await context.close()
}

let browser
let restoreLocation
try {
  const groomer = (await apiJson('/auth/login', null, 'POST', { email: 'groomer@email.com', password: 'admin' })).token
  const current = await apiJson('/providers/service-location', groomer)
  const loc = current.data
  restoreLocation = () => apiJson('/providers/service-location', groomer, 'PUT', {
    address: loc.address, postal_code: loc.postal_code, complement: loc.complement, latitude: loc.latitude, longitude: loc.longitude,
    radius_km: loc.radius_km, travel_fee_mode: loc.travel_fee_mode, travel_fee_per_km: loc.travel_fee_per_km,
    travel_fee_fixed: loc.travel_fee_fixed ?? null,
  })
  await apiJson('/providers/service-location', groomer, 'PUT', {
    address: ADDRESS, postal_code: '01310100', complement: null, radius_km: 8, travel_fee_mode: 'included', travel_fee_per_km: null,
  })
  browser = await launchBrowser()
  await mobileFlow(browser)
  await desktopFlow(browser)
} catch (error) {
  run.fail(error)
} finally {
  if (typeof restoreLocation === 'function') await restoreLocation().catch(error => run.fail(error))
  await run.finish(browser)
}
