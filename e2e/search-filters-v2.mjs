import { applySearchFilters, evidenceFile, launchBrowser, loginTutor, openPage, openSearchFilters, saveScreenshot, startRun } from './harness.mjs'
import { color, control } from './tokens.mjs'

// Plano 056 (SRCH-04): ordenar, preço, avaliação e raio saíram das pílulas para a folha "Filtros"
// (rascunho + "Ver N profissionais"; fechar descarta). As verificações de comportamento continuam as mesmas.
const plan = process.env.E2E_EVIDENCE_PLAN || '028-explorar-groomers-servicos'
const run = startRun({ command: 'node --import ./e2e/preload.mjs e2e/search-filters-v2.mjs', evidence: evidenceFile(plan, 'search-filters-v2.log') })
const { check } = run
const sheet = page => page.getByTestId('search-filter-sheet')
const shot = async (page, name, section) => {
  if (section) await sheet(page).getByRole('heading', { name: section, exact: true }).scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/filtros-v2/${name}.png`))
}
const names = ['Alfa', 'Beta', 'Gama', 'Delta']
const providers = names.map((name, index) => ({
  id: `offer-${index}`, provider_id: `provider-${index}`, service_id: 'banho', service_name: 'Banho', name,
  profile_picture: null, price: [50, 80, 110, 160][index], average_rating: [4, 4.5, 5, 0][index],
  review_count: [4, 12, 20, 0][index], distance_km: [1, 4, 8, 12][index], radius_km: 20,
  professional_types: ['Groomer'], is_verified: true, attends_at_home: true, available_today: index === 1,
  services: [
    { id: `offer-${index}`, service_id: 'banho', service_name: 'Banho', price: [50, 80, 110, 160][index] },
    ...(index === 0 ? [{ id: 'offer-alfa-tosa', service_id: 'tosa', service_name: 'Tosa', price: 140 }] : []),
  ],
}))
const SUFFIX = ', ver perfil'
const cardNames = page => page.getByRole('button', { name: /, ver perfil$/ }).evaluateAll((nodes, suffix) => nodes.map(node => node.getAttribute('aria-label').replace(suffix, '')), SUFFIX)
const expectNames = async (page, id, expected) => {
  await page.waitForFunction(({ expected, suffix }) => [...document.querySelectorAll('[role="button"]')].map(node => node.getAttribute('aria-label') || '').filter(label => label.endsWith(suffix)).map(label => label.replace(suffix, '')).join('|') === expected.join('|'), { expected, suffix: SUFFIX })
  check(id, JSON.stringify(await cardNames(page)) === JSON.stringify(expected), (await cardNames(page)).join(', '))
}
const open = async (page, label) => { await page.getByRole('button', { name: label, exact: true }).click() }
const radio = (page, label) => sheet(page).getByRole('radio', { name: label, exact: true })
const applyButton = page => sheet(page).getByRole('button', { name: /^Ver / })
const apply = page => applySearchFilters(page)
const closeSheet = async page => { await sheet(page).getByRole('button', { name: 'Fechar filtros', exact: true }).click(); await sheet(page).waitFor({ state: 'hidden' }) }
const digits = value => Number(value.replace(/\D/g, ''))
async function clearAll(page) { await openSearchFilters(page); await sheet(page).getByRole('button', { name: 'Limpar', exact: true }).click(); await apply(page) }

let browser
try {
  browser = await launchBrowser()
  const page = await openPage(browser)
  await page.route('**/api/v1/customer-addresses', route => route.fulfill({ json: { data: [{ id: 'address-fixture', label: 'home', address: 'Avenida Paulista, 1000, São Paulo', latitude: -23.5614, longitude: -46.6559, is_default: true }] } }))
  await page.route('**/api/v1/providers/coverage**', route => route.fulfill({ json: { data: { providers } } }))
  await loginTutor(page)
  await open(page, 'Buscar um serviço')
  await expectNames(page, 'FV2-01 lista inicial preserva relevância da API', names)

  await openSearchFilters(page)
  await radio(page, 'até R$ 80').click()
  check('FV2-01 escolher preço não altera resultados antes de Aplicar', (await cardNames(page)).length === 4)
  await shot(page, '01-preco-390', 'Preço')
  await closeSheet(page)
  await openSearchFilters(page)
  check('FV2-01 fechar a folha descarta preço em edição', await radio(page, 'Qualquer preço, selecionado').count() === 1)
  await radio(page, 'até R$ 80').click()
  await apply(page)
  await expectNames(page, 'FV2-02 teto de preço inclui limite e remove ofertas acima', ['Alfa', 'Beta'])
  const filters = page.getByRole('button', { name: /^Filtros/ }).first()
  check('FV2-06 contagem de filtros e destaque persistem após fechar', await page.getByRole('button', { name: 'Filtros, 2 aplicados', exact: true }).count() === 1 && await filters.evaluate((node, ink) => getComputedStyle(node).borderTopWidth === '2px' && getComputedStyle(node).borderTopColor === ink, color.text.primary))
  await openSearchFilters(page)
  await sheet(page).getByRole('button', { name: 'Limpar', exact: true }).click()
  check('FV2-01 Limpar ainda não altera lista aplicada', (await cardNames(page)).length === 2)
  await apply(page)
  await expectNames(page, 'FV2-01 Aplicar limpeza restaura lista', names)

  await openSearchFilters(page)
  const minField = sheet(page).getByRole('textbox', { name: 'Preço mínimo', exact: true })
  const maxField = sheet(page).getByRole('textbox', { name: 'Preço máximo', exact: true })
  await minField.fill('120')
  await maxField.fill('100')
  check('FV2-02 faixa invertida bloqueia Aplicar e explica erro', await applyButton(page).isDisabled() && await sheet(page).getByText('O preço mínimo não pode ser maior que o máximo.', { exact: true }).count() === 1)
  await minField.fill('-1')
  check('FV2-02 preço negativo é rejeitado (a máscara não aceita o sinal)', await minField.inputValue() === 'R$ 1', await minField.inputValue())
  await minField.fill('R$ 80,50')
  await maxField.fill('150,00')
  check('FV2-02 aceita moeda e centavos pt-BR', await applyButton(page).isEnabled() && await minField.inputValue() === 'R$ 80,50' && await maxField.inputValue() === 'R$ 150,00')
  await apply(page)
  await expectNames(page, 'FV2-02 considera outra oferta compatível do mesmo profissional', ['Alfa', 'Gama'])
  const alfa = page.getByRole('button', { name: `Alfa${SUFFIX}`, exact: true })
  const alfaText = await alfa.evaluate(node => { let parent = node.parentElement; while (parent && getComputedStyle(parent).borderTopWidth !== '1px') parent = parent.parentElement; return parent?.innerText })
  check('FV2-02 card recalcula oferta e preço exibido', alfaText.includes('140,00') && alfaText.includes('Tosa') && !alfaText.includes('Banho'))
  await page.getByRole('tab', { name: 'Serviços', exact: true }).click()
  check('FV2-02 grupos de serviços refletem ofertas filtradas', await page.getByRole('button', { name: /Tosa, 1 profissional, a partir de R\$\s*140,00/ }).count() === 1)
  await page.getByRole('tab', { name: 'Profissionais', exact: true }).click()
  await clearAll(page)

  await openSearchFilters(page)
  const minimum = sheet(page).getByRole('slider', { name: 'Preço mínimo', exact: true })
  const maximum = sheet(page).getByRole('slider', { name: 'Preço máximo', exact: true })
  await minimum.focus(); await minimum.press('ArrowRight')
  check('FV2-02 slider mínimo responde ao teclado e sincroniza campo', await minField.inputValue() === 'R$ 5', await minField.inputValue())
  await maximum.focus(); await maximum.press('ArrowLeft')
  check('FV2-02 slider máximo responde ao teclado e sincroniza campo', await maxField.inputValue() === 'R$ 295', await maxField.inputValue())
  await maximum.scrollIntoViewIfNeeded()
  const bounds = await maximum.boundingBox()
  await page.mouse.move(bounds.x + bounds.width - 28, bounds.y + bounds.height / 2); await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { steps: 10 }); await page.mouse.up()
  check('FV2-02 slider máximo responde a arrasto', digits(await maxField.inputValue()) < 295, await maxField.inputValue())
  await closeSheet(page)
  await openSearchFilters(page)
  check('FV2-01 fechar pelo X descarta edição', await radio(page, 'Qualquer preço, selecionado').count() === 1 && await minField.inputValue() === '')
  await minimum.focus(); await minimum.press('ArrowRight')
  await page.keyboard.press('Escape')
  await sheet(page).waitFor({ state: 'hidden' })
  await openSearchFilters(page)
  check('FV2-01 fechar com Esc e reabrir não confirma edição', await radio(page, 'Qualquer preço, selecionado').count() === 1)
  await closeSheet(page)

  await openSearchFilters(page)
  await radio(page, '4,5+').click()
  await shot(page, '02-avaliacao-390', 'Avaliação')
  await apply(page)
  await expectNames(page, 'FV2-03 nota mínima combina reputações corretamente', ['Beta', 'Gama'])
  await clearAll(page)
  await openSearchFilters(page)
  const reviewedSwitch = sheet(page).getByRole('switch', { name: 'Somente com avaliações', exact: true })
  await reviewedSwitch.click()
  check('FV2-06 switch tem alvo real de 48 pt e nenhum input oculto focável', (await reviewedSwitch.boundingBox()).height >= 48 && await reviewedSwitch.locator('input').count() === 0)
  await reviewedSwitch.focus(); await reviewedSwitch.press('Space'); await reviewedSwitch.press('Space')
  check('FV2-06 switch responde ao teclado', await reviewedSwitch.getAttribute('aria-checked') === 'true')
  await apply(page)
  await expectNames(page, 'FV2-03 somente avaliados exclui profissional sem avaliações', ['Alfa', 'Beta', 'Gama'])
  await clearAll(page)

  await openSearchFilters(page)
  await radio(page, 'Até 5 km').click()
  await shot(page, '03-raio-390', 'Distância')
  await apply(page)
  await expectNames(page, 'FV2-04 raio de 5 km', ['Alfa', 'Beta'])
  await openSearchFilters(page)
  const radius = sheet(page).getByRole('slider', { name: 'Raio em quilômetros', exact: true })
  await radius.focus(); await radius.press('ArrowRight')
  check('FV2-04 slider de raio atualiza resumo sem aplicar', await sheet(page).getByText('Até 6 km', { exact: true }).count() === 1 && (await cardNames(page)).length === 2)
  await radio(page, 'Sem limite').click(); await apply(page)
  await expectNames(page, 'FV2-04 sem limite restaura resultado já coberto pela API', names)

  for (const [label, expected] of [['Menor preço', names], ['Melhor avaliação', ['Gama', 'Beta', 'Alfa', 'Delta']], ['Mais próximos', names], ['Disponíveis hoje', ['Beta', 'Alfa', 'Gama', 'Delta']], ['Relevância', names]]) {
    await openSearchFilters(page)
    await radio(page, label).click()
    await apply(page)
    await expectNames(page, `FV2-05 ${label} ordena sem excluir`, expected)
  }
  await openSearchFilters(page)
  await radio(page, 'Melhor avaliação').click()
  await closeSheet(page)
  await expectNames(page, 'FV2-05 fechar a folha preserva ordem aplicada', names)

  for (const viewport of [{ width: 320, height: 844 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport)
    await openSearchFilters(page)
    await shot(page, `04-ordenar-${viewport.width}`, 'Ordenar por')
    check(`FV2-06 folha cabe em ${viewport.width}`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const applyBox = await applyButton(page).boundingBox()
    check(`FV2-06 ações com alvo de 44 pt (control.touch v1.1) em ${viewport.width}`, applyBox.height >= control.touch)
    if (viewport.width === 320) {
      for (const [label, file] of [['Preço', 'preco'], ['Avaliação', 'avaliacao'], ['Distância', 'raio']]) {
        await shot(page, `05-${file}-320`, label)
        check(`FV2-06 ${label} sem overflow em 320`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
    }
    await closeSheet(page)
  }
} catch (error) { run.fail(error) }
finally { await run.finish(browser) }
