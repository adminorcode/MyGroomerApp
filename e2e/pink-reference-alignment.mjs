import { evidenceFile, launchBrowser, loginTutor, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { inspectRenderedText } from './visual-audit.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '056-telas-tutor-v11'
const run = startRun({ command: 'node --import ./e2e/preload.mjs e2e/pink-reference-alignment.mjs', evidence: evidenceFile(plan, 'pink-reference-alignment.log') })
const { check } = run
const button = (page, name) => page.getByRole('button', { name, exact: true })
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/pink-${name}.png`))
const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}
// v1.1 (053/056): ação #C42D6F, pressionado #A3225A, link #B01256; seleção D-04 (branco, borda 2 px text.primary).
const ACTION = 'rgb(196, 45, 111)'
const ACTION_PRESSED = 'rgb(163, 34, 90)'
const LINK = 'rgb(176, 18, 86)'
const CANVAS = 'rgb(247, 243, 241)'
const TEXT = 'rgb(73, 47, 53)'
async function pair(control, label) {
  // A caixa pintada pode estar dentro da área de toque transparente (MGButton/MGChip).
  const background = await control.evaluate(el => {
    const painted = node => { const c = getComputedStyle(node); return c.borderTopWidth !== '0px' || c.backgroundColor !== 'rgba(0, 0, 0, 0)' }
    const box = painted(el) ? el : ([...el.querySelectorAll('*')].find(painted) ?? el)
    return getComputedStyle(box).backgroundColor
  })
  const foreground = await control.getByText(label, { exact: true }).evaluate(el => getComputedStyle(el).color)
  return { foreground, background, contrast: ratio(foreground, background) }
}
let browser
try {
  browser = await launchBrowser()
  const page = await openPage(browser)
  await openLogin(page)
  const enter = button(page, 'Entrar')
  let colors = await pair(enter, 'Entrar')
  check('PW-01 CTA usa o rosa de ação v1.1 #C42D6F com texto branco', colors.background === ACTION, JSON.stringify(colors))
  check('PA-02 texto normal sobre rosa mantém contraste AA', colors.foreground === 'rgb(255, 255, 255)' && colors.contrast >= 4.5, JSON.stringify(colors))
  await shot(page, 'login')

  await enter.hover()
  await page.mouse.down()
  await page.waitForTimeout(80)
  colors = await pair(enter, 'Entrar')
  check('PW-02 pressed real usa action.primaryPressed #A3225A', colors.background === ACTION_PRESSED, JSON.stringify(colors))
  check('PA-02 texto no pressed mantém contraste AA', colors.foreground === 'rgb(255, 255, 255)' && colors.contrast >= 4.5, JSON.stringify(colors))
  await shot(page, 'pressed')
  await page.mouse.move(1, 1)
  await page.mouse.up()

  await button(page, 'Não tem uma conta? Cadastre-se').click()
  const tutor = button(page, 'Sou tutor')
  colors = await pair(tutor, 'Sou tutor')
  check('PW-01 boas-vindas usa o mesmo rosa de ação v1.1', colors.background === ACTION, JSON.stringify(colors))
  // O símbolo da marca na boas-vindas é do 055; quando presente, fica sobre o rosa de ação v1.1 ou sem fundo próprio.
  const brand = page.getByTestId('artwork-brand-symbol').and(page.locator(':not([aria-hidden="true"] *)'))
  const brandColor = await brand.count() ? await brand.first().evaluate(el => getComputedStyle(el.parentElement).backgroundColor) : 'ausente'
  check('PW-01 símbolo da marca sem o rosa antigo #D95786', brandColor !== 'rgb(217, 87, 134)', brandColor)
  const outline = button(page, 'Sou profissional')
  const outlineColor = await outline.getByText('Sou profissional', { exact: true }).evaluate(el => getComputedStyle(el).color)
  check('PA-02 contorno usa action.link legível sobre o canvas', outlineColor === LINK && ratio(outlineColor, CANVAS) >= 4.5, outlineColor)
  await shot(page, 'welcome')

  const authenticated = await openPage(browser)
  await loginTutor(authenticated)
  const tab = authenticated.getByRole('tab', { name: /Início/ })
  const tabColor = await tab.getByText('Início', { exact: true }).evaluate(el => getComputedStyle(el).color)
  check('PA-02 rótulo da aba ativa usa action.link', tabColor === LINK && ratio(tabColor, 'rgb(255, 255, 255)') >= 4.5, tabColor)
  await button(authenticated, 'Abrir perfil').click()
  await button(authenticated, 'Design System').click()
  const primary = button(authenticated, 'Primário')
  await primary.scrollIntoViewIfNeeded()
  colors = await pair(primary, 'Primário')
  check('PW-01 componente compartilhado usa o rosa de ação v1.1', colors.background === ACTION, JSON.stringify(colors))
  const disabledButton = button(authenticated, 'Desabilitado').and(authenticated.locator('[aria-busy]'))
  check('PA-02 disabled e loading preservam bloqueio semântico', await disabledButton.isDisabled() && await button(authenticated, 'Carregando').isDisabled())
  await shot(authenticated, 'components')
  const chip = button(authenticated, 'Filtro')
  await chip.scrollIntoViewIfNeeded()
  colors = await pair(chip, 'Filtro')
  // D-04 (plano 053): chip selecionado é branco com borda 2 px text.primary e texto escuro.
  check('PA-02 chip selecionado segue D-04 (branco, texto text.primary, AA)', colors.background === 'rgb(255, 255, 255)' && colors.foreground === TEXT && colors.contrast >= 4.5, JSON.stringify(colors))
  check('PA-03 componentes visíveis sem candidatos de contraste', (await inspectRenderedText(authenticated)).candidates.length === 0)
  await shot(authenticated, 'selection')
  await chip.hover()
  await authenticated.mouse.down()
  colors = await pair(chip, 'Filtro')
  check('PA-02 chip suave pressionado mantém texto AA sem desvanecer', colors.contrast >= 4.5 && await chip.evaluate(el => getComputedStyle(el).opacity === '1'), JSON.stringify(colors))
  await shot(authenticated, 'selection-pressed')
  await authenticated.mouse.move(1, 1)
  await authenticated.mouse.up()
} catch (error) { run.fail(error) }
finally { await run.finish(browser) }
