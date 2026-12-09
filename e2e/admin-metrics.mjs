import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apiUrl, evidenceFile, fixtures, gateRoute, launchBrowser, loginAdmin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color, control } from './tokens.mjs'

// Épico 060, ticket 068 — métricas do beta no Início do admin.
// AC-01 cartões da semana com a anterior, troca de semana e estados (carregando, sem dados, erro)
// AC-02 números vêm da API (o app só exibe) · AC-04 a busca do tutor grava sem dado pessoal e o painel avisa o início do registro
// AC-ui tokens/MG, 1440, 390 e 320 px.
const plan = '060-admin-area/068-beta-metrics'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-metrics.mjs',
  evidence: evidenceFile(plan, 'admin-metrics.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
const METRICS = '**/api/v1/admin/metrics**'
const AREA = 'Adrianópolis'
const CITY = 'Manaus'
const CARDS = ['admin-metric-requests', 'admin-metric-acceptance', 'admin-metric-active', 'admin-metric-first-request', 'admin-metric-searches']

// `pg` vem da API, como em e2e/database.mjs (o app não depende dele).
const apiRequire = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API/package.json'))
const { Pool } = apiRequire('pg')
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const dateLabel = iso => iso.split('-').reverse().join('/')
const shortDate = iso => dateLabel(iso).slice(0, 5)
const weekRange = (start, end) => `${start.slice(0, 4) === end.slice(0, 4) ? shortDate(start) : dateLabel(start)} a ${dateLabel(end)}`

async function apiToken(account) {
  const response = await fetch(`${apiUrl}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account),
  })
  if (!response.ok) throw new Error(`login ${account.email} ${response.status}`)
  return (await response.json()).token
}

/** Busca do tutor sem resultado, longe de todos os profissionais do seed (gera uma linha no registro). */
async function tutorSearchWithoutResult() {
  const token = await apiToken(fixtures.tutor)
  const params = new URLSearchParams({ address: `Rua Sigilosa, 77 - ${AREA}, ${CITY} - AM, 69057-000`, latitude: '-3.1019', longitude: '-60.0250' })
  const response = await fetch(`${apiUrl}/api/v1/providers/coverage?${params}`, { headers: { Authorization: `Bearer ${token}` } })
  const body = await response.json()
  return { status: response.status, providers: body?.data?.providers?.length }
}

const isMetrics = res => res.url().includes('/api/v1/admin/metrics') && res.request().method() === 'GET' && res.status() === 200

async function parsed(response) {
  return { url: new URL(response.url()), data: (await response.json()).data }
}

async function metricsResponse(page, trigger) {
  const [response] = await Promise.all([page.waitForResponse(isMetrics, { timeout: 20000 }), trigger()])
  return parsed(response)
}

/** Atalhos das seções (ou o cartão de nenhuma seção) continuam na tela; no computador (071), "Pede sua atenção". */
async function sectionsVisible(page) {
  if ((page.viewportSize()?.width ?? 0) >= 1024) return page.getByTestId('admin-attention').isVisible()
  const list = page.getByRole('list', { name: 'Atalhos das seções' })
  if (await list.count()) return list.isVisible()
  return page.getByTestId('admin-home-empty').isVisible()
}

async function text(page, testID) {
  return (await page.getByTestId(testID).filter({ visible: true }).first().innerText()).trim()
}

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

/** Mesma formatação do app (só formatação, sem conta). */
const days = value => `${String(value).replace('.', ',')} ${value === 1 ? 'dia' : 'dias'}`

async function checkCardsMatch(page, data, label) {
  const week = data.current
  check(`AC-02 ${label}: pedidos = API`, await text(page, 'admin-metric-requests-value') === String(week.requests_created), await text(page, 'admin-metric-requests-value'))
  check(`AC-01 ${label}: pedidos com a semana anterior`, (await text(page, 'admin-metric-requests-previous')).includes(`Semana anterior: ${data.previous.requests_created}`))
  const rate = week.acceptance.rate_percent === null ? '—' : `${week.acceptance.rate_percent}%`
  check(`AC-02 ${label}: taxa de aceite = API`, await text(page, 'admin-metric-acceptance-value') === rate, await text(page, 'admin-metric-acceptance-value'))
  check(`AC-02 ${label}: profissionais ativos = API`, await text(page, 'admin-metric-active-value') === String(data.active_providers.count))
  const median = week.time_to_first_request.median_days === null ? '—' : days(week.time_to_first_request.median_days)
  check(`AC-02 ${label}: tempo até o primeiro pedido = API`, await text(page, 'admin-metric-first-request-value') === median, await text(page, 'admin-metric-first-request-value'))
  const searches = week.searches.tracked ? String(week.searches.without_result) : '—'
  check(`AC-02 ${label}: buscas sem resultado = API`, await text(page, 'admin-metric-searches-value') === searches, await text(page, 'admin-metric-searches-value'))
}

async function narrow(browser, size, label) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.setViewportSize(size)
  await loginAdmin(page)
  await page.getByTestId('admin-metric-requests').waitFor({ timeout: 20000 })
  const boxes = []
  for (const id of CARDS) boxes.push(await page.getByTestId(id).boundingBox())
  check(`AC-ui ${label}: cartões em uma coluna, dentro da tela`, boxes.every((box, index) => box && box.x >= 0 && box.x + box.width <= size.width + 1 && (index === 0 || box.y > boxes[index - 1].y)), JSON.stringify(boxes))
  const week = page.getByTestId('admin-metrics-week')
  const clipped = await week.evaluate(el => el.scrollWidth > el.clientWidth + 1)
  check(`AC-ui ${label}: período da semana sem corte`, !clipped, await week.innerText())
  const weekBox = await week.boundingBox()
  check(`AC-ui ${label}: período da semana em uma linha`, weekBox && weekBox.height <= 26, JSON.stringify(weekBox))
  for (const id of ['admin-metrics-previous-week', 'admin-metrics-next-week']) {
    const box = await page.getByTestId(id).boundingBox()
    check(`AC-ui ${label}: ${id} alvo ≥ ${control.touch}`, box && box.width >= control.touch && box.height >= control.touch, JSON.stringify(box))
  }
  check(`AC-ui ${label}: sem rolagem horizontal da página`, await overflow(page) <= 0, `excesso ${await overflow(page)}`)
  await shot(page, `admin-metrics-${label}`)
  await page.getByTestId('admin-metrics-areas').scrollIntoViewIfNeeded()
  await shot(page, `admin-metrics-${label}-areas`)
  await page.close()
}

let browser
try {
  // AC-04: busca real do tutor pela API grava a linha; nada pessoal na tabela.
  const before = Number((await pool.query('SELECT COUNT(*) FROM search_log')).rows[0].count)
  const search = await tutorSearchWithoutResult()
  check('AC-04 busca do tutor responde normalmente', search.status === 200 && search.providers === 0, JSON.stringify(search))
  const logged = (await pool.query('SELECT area_kind, area, city, has_result FROM search_log ORDER BY id DESC LIMIT 1')).rows[0]
  check('AC-04 busca gravada com bairro, cidade e sem resultado', Number((await pool.query('SELECT COUNT(*) FROM search_log')).rows[0].count) === before + 1
    && logged.area_kind === 'neighborhood' && logged.area === AREA && logged.city === CITY && logged.has_result === false, JSON.stringify(logged))
  const columns = (await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'search_log' ORDER BY ordinal_position")).rows.map(row => row.column_name)
  check('AC-04 registro sem usuário, endereço digitado ou coordenadas', columns.join(',') === 'id,searched_on,area_kind,area,city,service_id,category_id,has_result', columns.join(','))
  const dump = JSON.stringify((await pool.query('SELECT area, city FROM search_log')).rows)
  check('AC-04 registro não contém o endereço digitado', !dump.includes('Sigilosa') && !dump.includes('69057') && !dump.includes('-3.10'), dump)

  browser = await launchBrowser()
  const page = await openPage(browser, { viewport: 'desktop' })

  // Carregando: a parte das métricas mostra o indicador com texto; o restante do Início segue utilizável.
  await gateRoute(page, METRICS, { delayMs: 3000 })
  const firstResponse = page.waitForResponse(isMetrics, { timeout: 30000 })
  await loginAdmin(page)
  const loading = page.getByTestId('admin-metrics-loading')
  await loading.waitFor({ timeout: 10000 })
  check('AC-01 carregando: indicador com texto na seção', (await loading.innerText()).includes('Carregando as métricas'))
  check('AC-ui carregando: atalhos das seções continuam visíveis', await sectionsVisible(page))
  await shot(page, 'admin-metrics-1440-loading')
  // Caminho feliz: semana atual, números iguais aos da API.
  const first = await parsed(await firstResponse)
  await page.unroute(METRICS)
  await page.getByTestId('admin-metric-requests').waitFor({ timeout: 20000 })
  check('AC-02 pedido sem semana: a API escolhe a atual', !first.url.searchParams.has('week') && first.data.week.is_current === true, first.url.search)
  check('AC-01 cinco cartões de indicadores', (await Promise.all(CARDS.map(id => page.getByTestId(id).isVisible()))).every(Boolean))
  await checkCardsMatch(page, first.data, '1440 atual')
  check('AC-01 período da semana atual', await text(page, 'admin-metrics-week') === weekRange(first.data.week.start, first.data.week.end), await text(page, 'admin-metrics-week'))
  check('AC-01 selo "Semana atual"', await page.getByText('Semana atual', { exact: true }).isVisible())
  check('AC-01 próxima semana indisponível na semana atual', await page.getByTestId('admin-metrics-next-week').isDisabled())
  const areaRow = page.getByRole('list', { name: 'Buscas sem resultado por bairro' }).getByRole('listitem').filter({ hasText: AREA })
  check('AC-03 buscas sem resultado por bairro mostram a busca nova', await areaRow.count() === 1 && (await areaRow.innerText()).includes(`${AREA} · ${CITY}`), await page.getByTestId('admin-metrics-areas').innerText())
  const notice = page.getByTestId('admin-metrics-tracking-notice')
  check('AC-04 painel avisa desde quando as buscas são registradas', (await notice.innerText()).includes(dateLabel(first.data.searches_tracking_started_on)) && (await notice.innerText()).includes('não existem'), await notice.innerText())
  const noticeStyle = await notice.evaluate(el => ({
    background: getComputedStyle(el).backgroundColor,
    texts: [...el.querySelectorAll('*')].filter(node => node.childElementCount === 0 && node.textContent.trim()).map(node => getComputedStyle(node).color),
  }))
  check('AC-ui aviso em infoSurface com texto feedback.info', noticeStyle.background === color.feedback.infoSurface && noticeStyle.texts.length > 0 && noticeStyle.texts.every(value => value === color.feedback.info), JSON.stringify(noticeStyle))
  const cardBoxes = await Promise.all(CARDS.map(id => page.getByTestId(id).boundingBox()))
  const sameRow = (one, two) => Math.round(one.y) === Math.round(two.y) && two.x > one.x
  // 071: no computador largo, os quatro indicadores ficam numa linha e as buscas ocupam a linha de baixo inteira.
  check('AC-ui 1440: quatro indicadores por linha e buscas na linha toda', sameRow(cardBoxes[0], cardBoxes[1]) && sameRow(cardBoxes[1], cardBoxes[2]) && sameRow(cardBoxes[2], cardBoxes[3])
    && cardBoxes[4].y > cardBoxes[0].y && Math.abs(cardBoxes[4].width - (cardBoxes[3].x + cardBoxes[3].width - cardBoxes[0].x)) <= 1, JSON.stringify(cardBoxes))
  check('AC-ui 1440: sem rolagem horizontal', await overflow(page) <= 0)
  await shot(page, 'admin-metrics-1440')

  // Troca de semana: anterior (sem dados reais no seed) e volta.
  await gateRoute(page, METRICS, { delayMs: 1500 })
  const back = page.getByTestId('admin-metrics-previous-week')
  const previousPromise = metricsResponse(page, () => back.click())
  await page.getByTestId('admin-metrics-switching').waitFor({ timeout: 5000 })
  check('AC-ui troca de semana: indicador "Atualizando…" e setas desabilitadas', await back.isDisabled())
  const previous = await previousPromise
  await page.unroute(METRICS)
  check('AC-01 seta anterior pede a semana que a API indicou', previous.url.searchParams.get('week') === first.data.previous_week.start, previous.url.search)
  await page.getByTestId('admin-metrics-switching').waitFor({ state: 'detached', timeout: 10000 })
  check('AC-01 período mostra a semana anterior', await text(page, 'admin-metrics-week') === weekRange(previous.data.week.start, previous.data.week.end))
  check('AC-01 próxima semana habilitada fora da semana atual', !(await page.getByTestId('admin-metrics-next-week').isDisabled()))
  const previousEmpty = previous.data.current.requests_created === 0 && previous.data.current.searches.total === 0
    && previous.data.current.time_to_first_request.providers === 0 && previous.data.current.time_to_first_request.without_submission === 0
  if (previousEmpty) {
    await page.getByTestId('admin-metrics-empty').waitFor({ timeout: 10000 })
    check('AC-01 sem dados: estado vazio da semana', (await page.getByTestId('admin-metrics-empty').innerText()).includes('Sem dados nesta semana'))
    check('AC-04 sem dados: aviso de buscas não registradas', (await notice.innerText()).includes('não foram registradas') || (await notice.innerText()).includes('não existem'))
    await page.waitForTimeout(800) // MGEnter: captura depois da entrada
    await shot(page, 'admin-metrics-1440-empty')
  } else {
    await checkCardsMatch(page, previous.data, '1440 anterior')
  }
  const forward = await metricsResponse(page, () => page.getByTestId('admin-metrics-next-week').click())
  await page.getByTestId('admin-metric-requests').waitFor({ timeout: 10000 })
  check('AC-01 seta seguinte volta à semana atual', forward.url.searchParams.get('week') === first.data.week.start && forward.data.week.is_current)
  await checkCardsMatch(page, forward.data, '1440 de volta')

  // Erro e recuperação.
  await gateRoute(page, METRICS, { fail: true })
  await page.reload()
  const error = page.getByTestId('admin-metrics-error')
  await error.waitFor({ timeout: 20000 })
  check('AC-01 erro: mensagem e "Tentar novamente"', (await error.innerText()).includes('Não foi possível carregar as métricas') && await error.getByRole('button', { name: 'Tentar novamente' }).isVisible())
  check('AC-ui erro: atalhos das seções continuam visíveis', await sectionsVisible(page))
  await page.waitForTimeout(800) // MGEnter: captura depois da entrada
  await shot(page, 'admin-metrics-1440-error')
  await page.unroute(METRICS)
  await metricsResponse(page, () => error.getByRole('button', { name: 'Tentar novamente' }).click())
  await page.getByTestId('admin-metric-requests').waitFor({ timeout: 20000 })
  check('AC-01 erro: tentar novamente recupera os cartões', await page.getByTestId('admin-metrics-error').count() === 0)
  await page.close()

  await narrow(browser, { width: 390, height: 844 }, '390')
  await narrow(browser, { width: 320, height: 700 }, '320')
} catch (error) {
  run.fail(error)
} finally {
  // Restaura: tira a busca criada pelo spec.
  await pool.query('DELETE FROM search_log WHERE area = $1 AND city = $2', [AREA, CITY]).catch(() => {})
  await pool.end().catch(() => {})
  await run.finish(browser)
}
