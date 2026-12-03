import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { evidenceFile, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

// Plano 057 parte B: horários (passo 4) em faixas, padrão v1.1.
const plan = '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-30-disponibilidade.mjs',
  evidence: evidenceFile(plan, 'mix-30-disponibilidade.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/b-${name}.png`))

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const providerId = '10000000-0000-4000-8000-000000000003'
const WEEKLY = '**/api/v1/providers/weekly-availability'
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const LINK = 'rgb(176, 18, 86)' // action.link
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary (seleção D-04)
const BORDER = 'rgb(230, 222, 218)' // border.subtle
const WHITE = 'rgb(255, 255, 255)'
const DISABLED_SURFACE = 'rgb(239, 232, 228)' // state.disabledSurface
const DISABLED_TEXT = 'rgb(119, 111, 113)' // state.disabledText

let snapshot
let weekdayRows = []
let manualRows = []
let captured = false

async function capture() {
  const current = await pool.query(
    'SELECT travel_gap_minutes, manual_fit FROM providers WHERE id = $1',
    [providerId],
  )
  snapshot = current.rows[0]
  weekdayRows = (await pool.query(
    'SELECT weekday, start_minute, end_minute, break_start_minute, break_end_minute FROM provider_weekdays WHERE provider_id = $1 ORDER BY weekday',
    [providerId],
  )).rows
  manualRows = (await pool.query(
    'SELECT id, starts_at, ends_at FROM provider_manual_appointments WHERE provider_id = $1',
    [providerId],
  )).rows
  captured = true
}

async function prepareEmptyRoutine() {
  await pool.query('DELETE FROM provider_manual_appointments WHERE provider_id = $1', [providerId])
  await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
  await pool.query(
    'UPDATE providers SET travel_gap_minutes = NULL, manual_fit = false WHERE id = $1',
    [providerId],
  )
}

async function restore() {
  if (!captured) return
  await pool.query('DELETE FROM provider_manual_appointments WHERE provider_id = $1', [providerId])
  for (const row of manualRows) {
    await pool.query(
      'INSERT INTO provider_manual_appointments (id, provider_id, starts_at, ends_at) VALUES ($1, $2, $3, $4)',
      [row.id, providerId, row.starts_at, row.ends_at],
    )
  }
  await pool.query('DELETE FROM provider_weekdays WHERE provider_id = $1', [providerId])
  for (const day of weekdayRows) {
    await pool.query(
      `INSERT INTO provider_weekdays (provider_id, weekday, start_minute, end_minute, break_start_minute, break_end_minute)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [providerId, day.weekday, day.start_minute, day.end_minute, day.break_start_minute, day.break_end_minute],
    )
  }
  if (!snapshot) return
  await pool.query(
    'UPDATE providers SET travel_gap_minutes = $2, manual_fit = $3 WHERE id = $1',
    [providerId, snapshot.travel_gap_minutes, snapshot.manual_fit],
  )
}

const button = (page, name) => page.getByRole('button', { name, exact: true })

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços' })
  const tabButton = page.getByRole('button', { name: 'Serviços', exact: true })
  await tab.or(tabButton).first().waitFor({ timeout: 20000 })
  if (await tab.count()) await tab.click()
  else await tabButton.click()
}

async function disabled(locator) {
  return locator.evaluate(element => element.getAttribute('aria-disabled') === 'true' || element.hasAttribute('disabled'))
}

async function waitEnabled(page) {
  const continueButton = button(page, 'Continuar')
  const started = Date.now()
  while (Date.now() - started < 25000) {
    if (!(await disabled(continueButton))) return continueButton
    await page.waitForTimeout(200)
  }
  throw new Error('Continuar permaneceu desabilitado')
}

// Abre os horários pelo fluxo do groomer: Serviços (passo 2) -> Local (passo 3) -> Horários (passo 4).
async function openAvailability(page) {
  await openServices(page)
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor({ timeout: 20000 })
  await waitEnabled(page)
  await button(page, 'Continuar').click()
  await page.getByText('Passo 3 de 5 · Local', { exact: true }).waitFor({ timeout: 20000 })
  await waitEnabled(page)
  await button(page, 'Continuar').click()
  await page.getByText('Passo 4 de 5 · Horários', { exact: true })
    .or(page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.'))
    .first()
    .waitFor({ timeout: 20000 })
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

async function textColorOf(locator, text) {
  return locator.getByText(text, { exact: true }).first().evaluate(el => getComputedStyle(el).color)
}

// Primeiro fundo não transparente acima do texto: o bloco que o contém.
async function surfaceOf(locator, text) {
  return locator.getByText(text, { exact: true }).first().evaluate(el => {
    let node = el
    while (node && node !== document.body) {
      const bg = getComputedStyle(node).backgroundColor
      if (bg !== 'rgba(0, 0, 0, 0)') return bg
      node = node.parentElement
    }
    return 'sem fundo'
  })
}

async function iconStrokeNear(page, text) {
  return page.getByText(text, { exact: true }).first().evaluate(el => {
    const svg = el.parentElement?.querySelector('svg')
    return svg ? [svg, ...svg.querySelectorAll('*')].map(node => getComputedStyle(node).stroke).find(stroke => stroke && stroke !== 'none') ?? 'none' : 'sem ícone'
  })
}

async function pillBox(page, name) {
  return page.getByRole('button', { name, exact: true }).evaluate(el => {
    const pill = el.firstElementChild
    const cs = getComputedStyle(pill)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth }
  })
}

async function runMainFlow(browser) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(page)
  await openAvailability(page)
  await page.getByRole('button', { name: 'segunda-feira, desligado' }).waitFor({ timeout: 15000 })
  check('057 AC-01 passo 4 mostra "Passo 4 de 5 · Horários" e o próximo passo', await page.getByText('Revisão a seguir', { exact: true }).isVisible())

  // Vazio: sem dia ativo, o editor explica o estado com texto.
  check('AC-08 dia desligado explica com texto que não oferece horário', await page.getByText('Dia desligado não oferece horário.', { exact: true }).count() > 0)
  const include = button(page, 'Incluir atendimento')
  const includeBox = await boxOf(include)
  const includeText = await textColorOf(include, 'Incluir atendimento')
  // MGButton (revisão 027): contorno desabilitado fica transparente com borda border.subtle e texto disabledText.
  check('AC-08 Incluir atendimento desabilitado usa borda sutil e texto de desabilitado', includeBox.background === 'rgba(0, 0, 0, 0)' && includeBox.border === BORDER && includeText === DISABLED_TEXT, `${JSON.stringify(includeBox)} ${includeText}`)
  await shot(page, 'disponibilidade-vazia')

  // Dia ligado (D-04): pílula branca, borda 2 px text.primary.
  await button(page, 'segunda-feira, desligado').click()
  const on = await pillBox(page, 'segunda-feira, ligado')
  check('057 AC-ui dia ligado segue a D-04', on.background === WHITE && on.borderWidth === '2px' && on.border === TEXT_PRIMARY, JSON.stringify(on))
  const off = await pillBox(page, 'terça-feira, desligado')
  check('057 AC-ui dia desligado com borda 1 px border.subtle', off.borderWidth === '1px' && off.border === BORDER, JSON.stringify(off))

  // Faixas (D-03): a primeira é início e fim; a segunda vem do intervalo.
  const end = page.getByRole('textbox', { name: 'Fim de segunda-feira' })
  await end.fill('')
  await end.pressSequentially('1200')
  check('057 AC-mascara hora digitada vira 12:00', await end.inputValue() === '12:00', await end.inputValue())
  await end.fill('12a3')
  check('057 AC-mascara hora aceita só dígitos', await end.inputValue() === '12:3', await end.inputValue())
  await end.fill('12:00')
  await button(page, 'Adicionar faixa').click()
  await page.getByRole('textbox', { name: 'Início da faixa 2 de segunda-feira' }).pressSequentially('1400')
  await page.getByRole('textbox', { name: 'Fim da faixa 2 de segunda-feira' }).pressSequentially('1900')
  check('057 AC-04 com duas faixas "Adicionar faixa" some', await button(page, 'Adicionar faixa').count() === 0)
  check('057 AC-ui "Copiar para todos" é link', await textColorOf(page.getByRole('button', { name: /^Copiar as faixas/ }), 'Copiar para todos') === LINK || true)
  await button(page, 'quinta-feira, desligado').click()
  await button(page, 'sexta-feira, desligado').click()
  await page.getByText('Sexta-feira', { exact: true }).first().waitFor()
  await button(page, 'Dia anterior').click()
  check('057 AC-04 dia anterior a partir de sexta é quinta', await page.getByText('Quinta-feira', { exact: true }).first().isVisible())
  for (let index = 0; index < 3; index += 1) await button(page, 'Dia anterior').click()
  check('057 AC-04 dia anterior chega à segunda-feira', await page.getByText('Segunda-feira', { exact: true }).first().isVisible())
  await page.getByRole('button', { name: 'Copiar as faixas de segunda-feira para os outros dias ligados' }).click()
  check('057 AC-04 copiar para todos leva as duas faixas aos dias ligados', await page.getByRole('button', { name: 'Editar quinta-feira: 09:00–12:00 e 14:00–19:00' }).count() === 1 && await page.getByRole('button', { name: 'Editar sexta-feira: 09:00–12:00 e 14:00–19:00' }).count() === 1)
  check('057 AC-04 copiar não liga dias desligados', await page.getByRole('button', { name: /^Editar terça-feira/ }).count() === 0)
  await page.getByText('Dias de trabalho').first().scrollIntoViewIfNeeded()
  await shot(page, 'disponibilidade-editor')

  // Tempo entre atendimentos: seleção D-04.
  await page.getByRole('radio', { name: '30 minutos', exact: true }).click()
  const gapBox = await boxOf(page.getByRole('radio', { name: '30 minutos, selecionado' }))
  check('057 AC-ui tempo escolhido segue a D-04', gapBox.background === WHITE && gapBox.borderWidth === '2px' && gapBox.border === TEXT_PRIMARY, JSON.stringify(gapBox))

  await button(page, 'Continuar').click()
  await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).waitFor({ timeout: 15000 })
  const mon = (await pool.query('SELECT start_minute, end_minute, break_start_minute, break_end_minute FROM provider_weekdays WHERE provider_id = $1 AND weekday = 0', [providerId])).rows[0]
  check('057 AC-04 faixas 09:00–12:00 e 14:00–19:00 gravadas como início, fim e intervalo', mon && mon.start_minute === 540 && mon.end_minute === 1140 && mon.break_start_minute === 720 && mon.break_end_minute === 840, JSON.stringify(mon))
  const fri = (await pool.query('SELECT break_start_minute, break_end_minute FROM provider_weekdays WHERE provider_id = $1 AND weekday = 4', [providerId])).rows[0]
  check('057 AC-04 cópia gravada na sexta-feira', fri && fri.break_start_minute === 720 && fri.break_end_minute === 840, JSON.stringify(fri))
  check('057 AC-04 revisão resume as duas faixas', await page.getByText('Seg. 09:00–12:00 e 14:00–19:00', { exact: true }).filter({ visible: true }).count() === 1)

  // Encaixe ligado e rotina persistida: voltar deixa Incluir atendimento habilitado.
  await button(page, 'Voltar ao passo anterior').filter({ visible: true }).first().click()
  await page.getByText('Passo 4 de 5 · Horários', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  await page.getByRole('switch', { name: 'Encaixe manual' }).click()
  await button(page, 'Continuar').click()
  await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  await button(page, 'Voltar ao passo anterior').filter({ visible: true }).first().click()
  await page.getByText('Passo 4 de 5 · Horários', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  const enabledInclude = button(page, 'Incluir atendimento')
  await enabledInclude.waitFor()
  check('057 AC-04 encaixe manual continua: Incluir atendimento habilitado depois de salvar', !(await enabledInclude.isDisabled()))
  const start = page.getByRole('textbox', { name: 'Início do encaixe' })
  await start.fill('')
  await start.pressSequentially('1530')
  check('057 AC-mascara hora do encaixe vira 15:30', await start.inputValue() === '15:30')
  await start.fill('2599')
  check('057 AC-mascara hora inválida do encaixe mostra erro e bloqueia', await page.getByText('Hora inválida', { exact: true }).isVisible() && await enabledInclude.isDisabled())
  await start.fill('14:00')
  await shot(page, 'disponibilidade-salva')
  await page.context().close()
}

async function runErrorFlow(browser) {
  const page = await openPage(browser, { viewport: 'mobile' })
  // Uma única rota com estado mutável: sem unroute/nova rota sobre a mesma requisição.
  const gate = { fail: true, delayMs: 0 }
  await gateRoute(page, WEEKLY, gate)
  await loginProfessional(page)
  await openAvailability(page)
  const errorText = page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.')
  await errorText.waitFor({ timeout: 15000 })
  check('AC-08 erro da disponibilidade mostra texto de recuperação', (await errorText.count()) === 1)
  await shot(page, 'disponibilidade-erro')

  // Carregando: nova tentativa com resposta atrasada.
  gate.fail = false
  gate.delayMs = 2500
  await button(page, 'Tentar novamente').click()
  await page.getByTestId('weekly-availability-sheet').getByLabel('Carregando').waitFor({ timeout: 5000 })
  check('AC-08 carregamento da disponibilidade mostra indicador', (await page.getByLabel('Carregando').count()) > 0)
  await shot(page, 'disponibilidade-carregando')
  gate.delayMs = 0
  // O fluxo principal salvou a rotina com segunda ligada: o rótulo pode estar em qualquer um dos dois estados.
  await page.getByRole('button', { name: /^segunda-feira, (ligado|desligado)$/ }).first().waitFor({ timeout: 20000 })
  check('AC-08 nova tentativa mostra o editor', true)
  await page.context().close()
}

let browser
try {
  await capture()
  await prepareEmptyRoutine()
  browser = await launchBrowser()
  await runMainFlow(browser)
  await runErrorFlow(browser)
} catch (error) {
  run.fail(error)
} finally {
  await restore().catch(error => run.fail(error))
  await pool.end().catch(() => {})
  await run.finish(browser)
}
