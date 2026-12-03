import { evidenceFile, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = '027-mistura-acolhedora-editorial'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-37-rendimentos.mjs',
  evidence: evidenceFile(plan, 'mix-37-rendimentos.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))

const EARNINGS = '**/api/v1/providers/earnings'
// v1.1 (plano 057): dinheiro e ganhos em support.default (#007A77).
const SUPPORT = 'rgb(0, 122, 119)'
const WHITE = 'rgb(255, 255, 255)'
const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a, b) => { const v = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x); return (v[0] + 0.05) / (v[1] + 0.05) }

// Telas empilhadas permanecem no DOM: só interessa o que está visível.
const visible = locator => locator.filter({ visible: true })
const tab = page => page.getByRole('tab', { name: 'Rendimentos', exact: true })
  .or(page.getByRole('button', { name: 'Rendimentos', exact: true }))
  .first()

async function styleOf(locator) {
  return locator.evaluate(el => {
    const cs = getComputedStyle(el)
    return {
      color: cs.color,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      family: cs.fontFamily,
      background: cs.backgroundColor,
      radius: cs.borderRadius,
      border: cs.borderTopWidth,
    }
  })
}

let browser
try {
  browser = await launchBrowser()

  // --- Carregado (tela 37) ---
  const page = await openPage(browser)
  await loginProfessional(page)
  await tab(page).click()
  const totalLabel = visible(page.getByText('Total recebido', { exact: true }))
  await totalLabel.waitFor({ timeout: 20000 })

  // AC-07: destaque em support.default com o total e o valor a receber em branco (canvas G-Earnings).
  const summary = visible(page.getByTestId('earnings-summary'))
  const summaryStyle = await styleOf(summary)
  check('AC-07 destaque dos rendimentos em support.default', summaryStyle.background === SUPPORT, JSON.stringify(summaryStyle))
  const totalValue = totalLabel.locator('xpath=following-sibling::*[1]')
  const totalStyle = await styleOf(totalValue)
  check('AC-07 total recebido em Nunito 800 40 pt branco sobre support.default (contraste >= 4,5:1)', totalStyle.fontSize === '40px' && /Nunito-ExtraBold/.test(totalStyle.family) && totalStyle.color === WHITE && ratio(WHITE, SUPPORT) >= 4.5, `${JSON.stringify(totalStyle)} ${ratio(WHITE, SUPPORT).toFixed(2)}:1`)
  const pendingLabel = visible(page.getByText('A receber', { exact: true })).first()
  check('AC-07 valor a receber mostrado no destaque', await pendingLabel.count() === 1 && /^R\$/.test(await pendingLabel.locator('xpath=following-sibling::*[1]').innerText()))
  check('D-04 sem recorte mensal nem contagem de atendimentos', await visible(page.getByText(/Recebido em|Atendimentos/)).count() === 0)
  check('AC-13 nenhum rótulo de saldo disponível para saque', await visible(page.getByText('Disponível', { exact: true })).count() === 0)

  // Histórico: valor do repasse em support.default e status com texto.
  check('AC-07 título Histórico de repasses', await visible(page.getByText('Histórico de repasses', { exact: true })).count() === 1)
  const txSubtitle = visible(page.getByText(/ · /)).first()
  check('AC-07 histórico de repasses lista itens do seed', await txSubtitle.count() === 1)
  const txRow = visible(page.getByLabel(/, (Pago|A receber|Cancelado)$/)).first()
  const txAmountStyle = await styleOf(txRow.getByText(/R\$/).first())
  check('AC-07 valor do repasse em support.default', txAmountStyle.color === SUPPORT && ratio(SUPPORT, WHITE) >= 4.5, JSON.stringify(txAmountStyle))
  check('AC-07 repasse pago mostra o status "Pago"', await txRow.getByText('Pago', { exact: true }).count() === 1)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('AC-09 rendimentos sem rolagem horizontal em 390 px', overflow <= 0, String(overflow))
  await shot(page, 'rendimentos')

  // Status a receber: a resposta real ganha um repasse pendente (só nesta página).
  const pendingPage = await openPage(browser)
  await pendingPage.route(EARNINGS, async route => {
    const response = await route.fetch()
    const body = await response.json()
    const base = body.data.transactions[0]
    body.data.transactions = [{ ...base, id: 'e2e-pending', amount: 54, transaction_status: 'pending', service_name: 'Tosa' }, ...body.data.transactions]
    body.data.pending = 54
    await route.fulfill({ response, json: body })
  })
  await loginProfessional(pendingPage)
  await tab(pendingPage).click()
  await visible(pendingPage.getByText('Tosa', { exact: true })).waitFor({ timeout: 20000 })
  check('AC-07 repasse pendente mostra o status "A receber" com texto', await visible(pendingPage.getByText('A receber', { exact: true })).count() === 2)
  await shot(pendingPage, 'rendimentos-a-receber')
  await pendingPage.close()

  // --- Carregando (tela 37): indicador com rótulo acessível ---
  const loading = await openPage(browser)
  const slow = { fail: false, delayMs: 2500 }
  await gateRoute(loading, EARNINGS, slow)
  await loginProfessional(loading)
  await tab(loading).click()
  const spinner = visible(loading.getByLabel('Carregando rendimentos', { exact: true }))
  await spinner.waitFor({ timeout: 10000 })
  check('AC-08 carregamento mostra indicador com rótulo', await spinner.count() === 1)
  await shot(loading, 'rendimentos-carregando')
  await visible(loading.getByText('Total recebido', { exact: true })).waitFor({ timeout: 20000 })

  // --- Erro e recuperação (tela 37) ---
  const failing = await openPage(browser)
  const gate = { fail: true, delayMs: 0 }
  await gateRoute(failing, EARNINGS, gate)
  await loginProfessional(failing)
  await tab(failing).click()
  const errorText = visible(failing.getByText('Não foi possível carregar os rendimentos.', { exact: true }))
  await errorText.waitFor({ timeout: 40000 })
  check('AC-08 erro mostra mensagem com texto', await errorText.count() === 1)
  const retry = visible(failing.getByRole('button', { name: 'Tentar novamente', exact: true }))
  check('AC-08 erro oferece tentar novamente', await retry.count() === 1)
  await shot(failing, 'rendimentos-erro')
  gate.fail = false
  await retry.click()
  await visible(failing.getByText('Total recebido', { exact: true })).waitFor({ timeout: 20000 })
  check('AC-08 tentar novamente recupera o resumo', await visible(failing.getByText('Total recebido', { exact: true })).count() === 1)

  // --- Vazio (tela 37): API real com histórico vazio ---
  // gateRoute só atrasa ou aborta; aqui a resposta real recebe lista vazia para exercitar o estado vazio.
  const empty = await openPage(browser)
  await empty.route(EARNINGS, async route => {
    const response = await route.fetch()
    const body = await response.json()
    body.data.transactions = []
    await route.fulfill({ response, json: body })
  })
  await loginProfessional(empty)
  await tab(empty).click()
  const emptyTitle = visible(empty.getByText('Nenhum repasse', { exact: true }))
  await emptyTitle.waitFor({ timeout: 20000 })
  check('AC-08 vazio explica que ainda não há repasses', await emptyTitle.count() === 1
    && await visible(empty.getByText('Nenhum repasse ainda. Atendimentos concluídos aparecem aqui.', { exact: true })).count() === 1)
  check('AC-08 vazio mantém o destaque do total', await visible(empty.getByTestId('earnings-summary')).count() === 1)
  await shot(empty, 'rendimentos-vazio')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
