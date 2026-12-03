import { evidenceFile, launchBrowser, loginTutor, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '027-mistura-acolhedora-editorial'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-39-vitrine.mjs',
  evidence: evidenceFile(plan, 'mix-39-vitrine.log'),
})
const { check } = run
// A vitrine rola dentro do MGScreen (ScrollView interno), então fullPage não captura as seções: rola até o alvo.
const shot = async (page, name, target) => {
  await target.scrollIntoViewIfNeeded()
  await saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
}
const button = (page, name) => page.getByRole('button', { name, exact: true })

// v1.1 (053/056): ação #C42D6F, valores em support.default, destaque em surface.band, seleção D-04.
const PINK_CTA = 'rgb(196, 45, 111)' // action.primary
const BAND = 'rgb(251, 241, 236)' // surface.band
const SUPPORT = 'rgb(0, 122, 119)' // support.default
const CANVAS = 'rgb(247, 243, 241)' // surface.canvas
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary
const WHITE = 'rgb(255, 255, 255)'

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}

// Estilo computado do próprio elemento.
const computed = locator => locator.evaluate(el => {
  // Caixa pintada (MGButton/MGChip têm área de toque transparente por fora).
  const painted = node => { const c = getComputedStyle(node); return c.borderTopWidth !== '0px' || c.backgroundColor !== 'rgba(0, 0, 0, 0)' }
  const box = painted(el) ? el : ([...el.querySelectorAll('*')].find(painted) ?? el)
  const cs = getComputedStyle(el)
  const bs = getComputedStyle(box)
  return {
    color: cs.color,
    background: bs.backgroundColor,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    family: cs.fontFamily,
    letterSpacing: cs.letterSpacing,
    textTransform: cs.textTransform,
    fontVariant: cs.fontVariantNumeric || cs.fontVariant,
    radius: bs.borderRadius,
    borderWidth: bs.borderTopWidth,
    disabled: el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'),
    busy: el.getAttribute('aria-busy'),
  }
})

// Superfície do card: pai direto do texto (MGCard renderiza o conteúdo em filhos diretos).
const cardOf = locator => locator.locator('xpath=..')

let browser
try {
  browser = await launchBrowser()
  const page = await openPage(browser)
  await loginTutor(page)
  await button(page, 'Abrir perfil').click()
  await button(page, 'Design System').click()
  await page.getByText('Showcase de desenvolvimento', { exact: false }).waitFor({ timeout: 15000 })
  // Topo da vitrine (botão Voltar e título), antes de qualquer rolagem.
  await saveScreenshot(page, evidenceFile(plan, 'ui-review/vitrine-topo.png'))

  // Tipografia: numeric grande (antigo priceLarge) em Nunito 800, support.default.
  const price = await computed(page.getByTestId('type-numeric-large'))
  check('v1.1 numeric grande em 40 pt Nunito 800 com números tabulares', price.fontSize === '40px' && /Nunito-ExtraBold/.test(price.family) && /tabular-nums/.test(price.fontVariant), JSON.stringify(price))
  check('v1.1 valor em support.default sobre o canvas (4,5:1 ou mais)', price.color === SUPPORT && ratio(price.color, CANVAS) >= 4.5, price.color)

  // Cards: padrão branco e destaque em surface.band (raio 12).
  const standard = await computed(page.getByTestId('card-default'))
  check('v1.1 card padrão branco com raio 12 pt e borda 1 pt', standard.radius === '12px' && standard.borderWidth === '1px' && standard.background === WHITE, JSON.stringify(standard))
  const band = await computed(cardOf(page.getByText('Card destaque', { exact: true }).first()))
  check('v1.1 card destaque em surface.band', band.background === BAND, JSON.stringify(band))
  await shot(page, 'mix-39-cards', page.getByText('Card padrão', { exact: true }))

  // Resumo em bilhete: total em numeric support.default.
  const ticketTotal = await computed(page.getByText('R$ 120,00', { exact: true }).last())
  check('v1.1 total do resumo em support.default', ticketTotal.color === SUPPORT, JSON.stringify(ticketTotal))
  await shot(page, 'mix-39-bilhete', page.getByText('R$ 120,00', { exact: true }).last())

  check('v1.1 avatar do profissional presente', await page.getByLabel('Marina', { exact: true }).count() >= 1)

  // CTA em action.primary; chip selecionado segue D-04.
  const primary = await computed(button(page, 'Primário'))
  const primaryText = await computed(button(page, 'Primário').getByText('Primário', { exact: true }))
  check('AC-02 CTA primário em action.primary com texto branco', primary.background === PINK_CTA && primaryText.color === WHITE, JSON.stringify(primary))
  const chip = await computed(button(page, 'Filtro'))
  check('AC-03 D-04 chip selecionado branco (nunca rosa claro)', chip.background === WHITE, JSON.stringify(chip))

  // Estados: carregando, desabilitado e sucesso/badges com texto (AC-08, AC-09)
  const loading = await computed(button(page, 'Carregando'))
  check('AC-08 estado carregando sinaliza aria-busy e bloqueia', loading.busy === 'true' && loading.disabled, JSON.stringify(loading))
  // Há um MGChip também chamado "Desabilitado"; o botão MGButton é o primeiro na ordem da vitrine.
  const disabled = await computed(button(page, 'Desabilitado').first())
  check('AC-08 estado desabilitado bloqueia o botão', disabled.disabled, JSON.stringify(disabled))
  check('AC-09 badges de status com texto', await page.getByText('Pendente', { exact: true }).count() >= 1 && await page.getByText('Confirmado', { exact: true }).count() >= 1 && await page.getByText('Erro', { exact: true }).count() >= 1)
  await shot(page, 'mix-39-componentes', page.getByText('Padrões de domínio', { exact: true }))
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
