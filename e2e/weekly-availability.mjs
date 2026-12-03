import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  checkContrast,
  evidenceFile,
  launchBrowser,
  loginProfessional,
  openPage,
  startRun,
} from './harness.mjs'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))

const session = startRun({
  command: 'node e2e/weekly-availability.mjs',
  evidence: evidenceFile('057-telas-profissional-v11', 'weekly-availability.log'),
})
const { check } = session
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const providerId = '10000000-0000-4000-8000-000000000003'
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

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços' })
  const button = page.getByRole('button', { name: 'Serviços', exact: true })
  await tab.or(button).first().waitFor({ timeout: 20000 })
  if (await tab.count()) await tab.click()
  else await button.click()
}

// O seed cria reservas de hoje a +2 dias, com duração padrão de 10 h; o encaixe usa uma data de sete ou mais dias à frente, sem reserva.
function freeIncludeDate() {
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + 10 * 24 * 60 * 60 * 1000))
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

async function disabled(locator) {
  return locator.evaluate(element => element.getAttribute('aria-disabled') === 'true' || element.hasAttribute('disabled'))
}

async function openAvailability(page) {
  await openServices(page)
  await page.getByText('Dados do serviço', { exact: true }).waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByText('Passo 3 de 5 · Local', { exact: true }).waitFor({ timeout: 20000 })
  const continueLocation = page.getByRole('button', { name: 'Continuar', exact: true })
  const started = Date.now()
  while (Date.now() - started < 25000) {
    if (!(await disabled(continueLocation))) break
    await page.waitForTimeout(200)
  }
  await continueLocation.click()
  await page.getByText('Passo 4 de 5 · Horários', { exact: true })
    .or(page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.'))
    .first()
    .waitFor({ timeout: 20000 })
}

async function run() {
  await capture()
  await prepareEmptyRoutine()
  const browser = await launchBrowser()
  const page = await openPage(browser, { viewport: 'mobile' })
  try {
    let mode = 'fail'
    await page.route('**/api/v1/providers/weekly-availability**', async route => {
      const url = route.request().url()
      if (route.request().method() !== 'GET' || url.includes('/slots') || url.includes('/appointments')) {
        return route.continue()
      }
      if (mode === 'fail') return route.abort()
      if (mode === 'delay') await new Promise(resolve => setTimeout(resolve, 1200))
      return route.continue()
    })

    await loginProfessional(page)
    await openAvailability(page)
    await page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.').waitFor({ timeout: 15000 })
    check('erro', true)

    mode = 'delay'
    await page.getByRole('button', { name: 'Tentar novamente' }).click()
    await page.getByTestId('weekly-availability-sheet').getByLabel('Carregando').waitFor({ timeout: 5000 })
    check('carregando', true)
    mode = 'pass'
    await page.getByRole('button', { name: 'segunda-feira, desligado' }).waitFor({ timeout: 15000 })
    await checkContrast(page, page.getByRole('heading', { name: 'Seus horários', exact: true }), 'tema claro em 390', check)
    await page.setViewportSize({ width: 1440, height: 900 })
    await checkContrast(page, page.getByRole('heading', { name: 'Seus horários', exact: true }), 'tema claro em 1440', check)
    await page.setViewportSize({ width: 390, height: 844 })

    const review = page.getByRole('button', { name: 'Continuar', exact: true })
    const include = page.getByRole('button', { name: 'Incluir atendimento' })
    check('vazio', await page.getByRole('button', { name: 'segunda-feira, desligado' }).isVisible() && !(await disabled(review)) && await page.getByText('Resumo da semana', { exact: true }).count() === 0)
    await review.click()
    await page.getByText('Escolha de 15 em 15 minutos, até 2 horas.', { exact: true }).waitFor({ timeout: 5000 })

    await page.getByRole('button', { name: 'segunda-feira, desligado' }).click()
    await page.getByRole('textbox', { name: 'Fim de segunda-feira' }).fill('0800')
    check('AC-mascara', await page.getByRole('textbox', { name: 'Fim de segunda-feira' }).inputValue() === '08:00', 'hora digitada vira 08:00')
    await review.click()
    await page.getByText('O fim de segunda-feira precisa ser depois do início.', { exact: true }).waitFor()
    check('AC-02', await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).count() === 0, 'fim antes do início não abre a revisão')

    await page.getByRole('textbox', { name: 'Fim de segunda-feira' }).fill('13:00')
    await page.getByRole('button', { name: 'Adicionar faixa', exact: true }).click()
    await page.getByRole('textbox', { name: 'Início da faixa 2 de segunda-feira' }).fill('12:00')
    await page.getByRole('textbox', { name: 'Fim da faixa 2 de segunda-feira' }).fill('15:00')
    await review.click()
    await page.getByText('As faixas de segunda-feira não podem se sobrepor, e cada uma termina depois de começar.', { exact: true }).waitFor()
    check('AC-02', await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).count() === 0, 'faixas sobrepostas não abrem a revisão')

    await page.getByRole('button', { name: 'Remover faixa 2 de segunda-feira', exact: true }).click()
    check('D-03', await page.getByRole('textbox', { name: 'Fim de segunda-feira' }).inputValue() === '13:00', 'remover a faixa 2 apaga o intervalo e mantém o fim da faixa 1')
    await page.getByRole('radio', { name: '30 minutos', exact: true }).click()
    check('AC-05', !(await disabled(review)), 'rotina válida libera a revisão')
    await review.click()
    await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
    await page.getByText('30 min entre atendimentos', { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 })
    check('AC-03', await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).isVisible(), '30 minutos abrem a revisão')

    await page.getByRole('button', { name: 'Voltar ao passo anterior', exact: true }).filter({ visible: true }).first().click()
    await page.getByText('Passo 4 de 5 · Horários', { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 })
    await page.getByRole('radio', { name: '15 minutos', exact: true }).click()
    await review.click()
    await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
    await page.getByText('15 min entre atendimentos', { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 })
    check('AC-03', await page.getByText('30 min entre atendimentos', { exact: true }).filter({ visible: true }).count() === 0, '15 minutos substitui a seleção de 30')

    await page.getByRole('button', { name: 'Voltar ao passo anterior', exact: true }).filter({ visible: true }).first().click()
    await page.getByText('Passo 4 de 5 · Horários', { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'segunda-feira, ligado' }).click()
    await page.getByText('Dia desligado não oferece horário.', { exact: true }).waitFor({ timeout: 15000 })
    check('AC-01', await page.getByRole('button', { name: 'segunda-feira, desligado' }).isVisible(), 'dia desligado não oferece horário')
    await page.getByRole('button', { name: 'segunda-feira, desligado' }).click()
    await page.getByRole('textbox', { name: 'Início de segunda-feira' }).fill('09:00')
    await page.getByRole('textbox', { name: 'Fim de segunda-feira' }).fill('13:00')
    await page.getByRole('radio', { name: '30 minutos', exact: true }).click()
    check('AC-04', await disabled(include) && await page.getByText('Encaixe manual desligado. Horário fora da rotina não entra.', { exact: true }).isVisible(), 'encaixe desligado recusa a inclusão')
    await page.getByRole('switch', { name: 'Encaixe manual' }).click()
    await review.click()
    await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Voltar ao passo anterior', exact: true }).filter({ visible: true }).first().click()
    await page.getByRole('textbox', { name: 'Data do encaixe' }).waitFor({ timeout: 15000 })
    await page.getByRole('textbox', { name: 'Data do encaixe' }).fill(freeIncludeDate())
    await page.getByRole('button', { name: 'Incluir atendimento' }).click()
    await page.getByText('Atendimento incluído.', { exact: true }).waitFor({ timeout: 15000 })
    check('AC-04', true, 'encaixe ligado inclui horário fora da rotina')

    await page.getByRole('button', { name: 'Voltar ao passo anterior', exact: true }).filter({ visible: true }).first().click()
    await page.getByText('Passo 3 de 5 · Local', { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 })
    check('AC-05', true, 'voltar abre o local de atendimento')
    await page.getByRole('button', { name: 'Continuar', exact: true }).click()
    await page.getByRole('textbox', { name: 'Início de segunda-feira' }).waitFor({ timeout: 15000 })
    const keptStart = await page.getByRole('textbox', { name: 'Início de segunda-feira' }).inputValue()
    const keptSwitch = await page.getByRole('switch', { name: 'Encaixe manual' }).getAttribute('aria-checked')
    const keptGap = await page.getByRole('radio', { name: '30 minutos, selecionado' }).count()
    check('AC-05', keptStart === '09:00' && keptSwitch === 'true' && keptGap === 1, `inicio=${keptStart} encaixe=${keptSwitch} gap30=${keptGap}`)
  } finally {
    await page.context().close()
    await browser.close()
  }
}

run()
  .catch(error => session.fail(error))
  .finally(async () => {
    await restore().catch(error => session.fail(error))
    await pool.end()
    await session.finish()
  })
