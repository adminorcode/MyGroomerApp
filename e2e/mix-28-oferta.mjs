import { evidenceFile, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

// Plano 057 parte B: editor de oferta no padrão v1.1 (canvas G-ServiceOfferEditor).
const plan = '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-28-oferta.mjs',
  evidence: evidenceFile(plan, 'mix-28-oferta.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/b-${name}.png`))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary
const BAND = 'rgb(251, 241, 236)' // surface.band
const ERROR = 'rgb(140, 58, 34)' // feedback.error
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
    family: getComputedStyle(el).fontFamily,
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

  const page = await openPage(browser)
  await loginProfessional(page)
  await openServices(page)
  await button(page, 'Editar Banho').click()

  // --- Editor de oferta: serviço existente ---
  await page.getByRole('textbox', { name: 'Preço pequeno' }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  const band = await visible(page.getByTestId('service-offer-editor-band'))
  check('057 AC-01 editor é tarefa em BandSheet (faixa surface.band)', band !== null && await band.evaluate(el => getComputedStyle(el).backgroundColor) === BAND)
  const title = await visible(page.getByRole('heading', { name: 'Editar serviço', exact: true }))
  check('057 AC-ui título "Editar serviço" em Nunito 800', title !== null && /Nunito/.test((await styleOf(title)).family))
  const dogs = await Promise.all(['small', 'medium', 'large'].map(async size => {
    const icon = await visible(page.getByTestId(`dog-${size}`))
    return icon ? icon.locator('svg').evaluate(el => el.getAttribute('width')) : null
  }))
  check('057 AC-05 ícone dog em três tamanhos (16, 20, 24)', dogs.join('|') === '16|20|24', dogs.join('|'))
  const small = await visible(page.getByRole('textbox', { name: 'Preço pequeno' }))
  check('057 AC-mascara preço existente aparece mascarado em R$', small !== null && /^R\$ \d{1,3}(\.\d{3})*,\d{2}$/.test(await small.inputValue()), small ? await small.inputValue() : '')
  if (small) {
    await small.fill('')
    await small.pressSequentially('7550')
    check('057 AC-mascara digitação do preço vira R$ 75,50', await small.inputValue() === 'R$ 75,50', await small.inputValue())
    await small.press('End')
    await small.press('Backspace')
    check('057 AC-mascara Backspace apaga o último dígito (R$ 7,55)', await small.inputValue() === 'R$ 7,55', await small.inputValue())
    await small.fill('')
    await small.pressSequentially('20000000')
    const priceError = await visible(page.getByText('Maior que zero, até R$ 100.000,00', { exact: true }))
    check('057 AC-mascara preço acima do teto mostra erro no campo', priceError !== null && (await styleOf(priceError)).color === ERROR)
    await small.fill('')
    await small.pressSequentially('8000')
  }
  const duration = await visible(page.getByRole('textbox', { name: 'Duração pequeno' }))
  if (duration) {
    await duration.fill('0')
    check('057 AC-05 duração 0 mostra erro no campo', (await visible(page.getByText('De 1 a 600 minutos', { exact: true }))) !== null)
    await duration.fill('abc45')
    check('057 AC-05 duração aceita só dígitos', await duration.inputValue() === '45', await duration.inputValue())
    await duration.fill('40')
  }
  const active = await visible(page.getByRole('switch', { name: 'Serviço ativo' }))
  check('057 AC-ui "Serviço ativo" é interruptor acessível', active !== null && await active.getAttribute('aria-checked') === 'true')

  // Tipo escolhido: D-04 (fundo branco, borda 2 px text.primary, texto 800).
  const selectedType = await visible(page.locator('[role="radio"][aria-checked="true"]'))
  check('057 AC-05 tipo de atuação escolhido segue a D-04', selectedType !== null)
  if (selectedType) {
    const typeBox = await boxOf(selectedType)
    check('057 AC-05 chip escolhido: fundo branco e borda 2 px text.primary', typeBox.borderWidth === '2px' && typeBox.border === TEXT_PRIMARY, JSON.stringify(typeBox))
  }

  const save = button(page, 'Salvar serviço')
  const saveBox = await boxOf(save)
  const saveText = await styleOf(save.getByText('Salvar serviço', { exact: true }))
  check('AC-02 Salvar serviço é CTA action.primary com texto branco', saveBox.background === CTA_PINK && saveText.color === WHITE, JSON.stringify(saveBox))
  await shot(page, 'oferta-existente')
  await save.click()
  const savedCard = await visible(page.getByLabel('Pequeno: R$ 80,00, 40 min'))
  check('057 AC-05 voltar ao cardápio mostra o preço e a duração editados', savedCard !== null)

  // --- Novo serviço ---
  await button(page, 'Adicionar serviço').click()
  await page.getByRole('heading', { name: 'Novo serviço', exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  const nameField = await visible(page.getByRole('textbox', { name: 'Nome do serviço', exact: true }))
  check('AC-13 campo Nome do serviço segue no editor de serviço novo', nameField !== null)
  // Plano 074: serviço novo começa sem espécie; o preço por porte aparece ao marcar Cão.
  await page.getByTestId('service-species-dog').filter({ visible: true }).click()
  const emptyPrice = await visible(page.getByRole('textbox', { name: 'Preço grande' }))
  check('AC-08 porte sem preço mostra campo vazio com exemplo R$ 0,00', emptyPrice !== null && await emptyPrice.inputValue() === '' && await emptyPrice.getAttribute('placeholder') === 'R$ 0,00')
  check('AC-08 serviço novo pode ser removido', (await visible(page.getByRole('button', { name: /^Remover / }))) !== null)
  await shot(page, 'oferta-novo')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
