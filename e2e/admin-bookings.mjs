import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { appUrl, evidenceFile, gateRoute, launchBrowser, loginAdmin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Épico 060, ticket 064 — consulta de atendimentos (só leitura, D10).
// AC-01 lista de todos, mais recente primeiro, colunas e paginação · AC-02 filtros de status, período e nome na URL
// AC-03 detalhe com pet, endereço, valores, histórico e avaliação · AC-04 sem ação de alterar
// AC-mascara dd/mm/aaaa na digitação, recusa de data inválida e de fim antes do início · AC-ui estados e larguras.
const plan = '060-admin-area/064-admin-bookings'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-bookings.mjs',
  evidence: evidenceFile(plan, 'admin-bookings.log'),
})
const { check } = run
// Espera a entrada animada (MGEnter) terminar antes da captura.
const shot = async (page, name) => {
  await page.waitForTimeout(600)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
}

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))

// Dados do seed local (API/src/scripts/seed-local.ts).
const seedId = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const SEED = { tutor: seedId(1), offer: seedId(10), pet: seedId(60), completedWithReview: seedId(23) }
const SEED_BOOKINGS = 5
const PAGE_SIZE = 20

// Dados do spec: uma tutora com 21 pedidos em janeiro de 2025 (12h UTC = 9h em Brasília), removidos no fim.
const marina = { id: randomUUID(), name: 'Marina Consulta', email: `e2e-064-${Date.now()}@mygroomer.test` }
const STATUSES = ['completed', 'cancelled', 'confirmed']
const extra = Array.from({ length: 21 }, (_, index) => ({
  id: randomUUID(),
  day: index + 1,
  status: STATUSES[index % STATUSES.length],
}))
const TOTAL = SEED_BOOKINGS + extra.length
const withPet = extra[3] // 04/01/2025, concluído, com pet, endereço, valor e pagamento.
const ADDRESS = 'Rua Padre Chagas, 300 - Moinhos de Vento, Porto Alegre - RS'

let pool
async function seed() {
  pool = new Pool({ connectionString: process.env.DATABASE_URL })
  await pool.query(
    "INSERT INTO users(id, name, email, password, role, email_verified_at) VALUES ($1,$2,$3,'x','customer',NOW())",
    [marina.id, marina.name, marina.email],
  )
  for (const booking of extra) {
    const scheduled = `2025-01-${String(booking.day).padStart(2, '0')}T12:00:00Z`
    const pet = booking === withPet ? SEED.pet : null
    await pool.query(
      `INSERT INTO bookings(id, customer_id, provider_service_id, scheduled_at, booking_status, customer_location, pet_id,
          service_price, duration_minutes, created_at, updated_at, completed_at)
       VALUES ($1,$2,$3,$4,$5::booking_status_type,$6,$7,$8,60,$4::timestamptz - INTERVAL '5 days',$4::timestamptz - INTERVAL '5 days',
          CASE WHEN $5::text = 'completed' THEN $4::timestamptz + INTERVAL '2 hours' ELSE NULL END)`,
      [booking.id, marina.id, SEED.offer, scheduled, booking.status, booking === withPet ? ADDRESS : 'Endereço de teste', pet, booking === withPet ? 95.5 : 80],
    )
  }
  await pool.query(
    "INSERT INTO payments(booking_id, customer_id, amount, payment_status, payment_date) VALUES ($1,$2,95.5,'success','2025-01-01T10:00:00Z')",
    [withPet.id, marina.id],
  )
}

async function restore() {
  if (!pool) return
  try {
    await pool.query('DELETE FROM payments WHERE customer_id = $1', [marina.id])
    await pool.query('DELETE FROM bookings WHERE customer_id = $1', [marina.id])
    await pool.query('DELETE FROM users WHERE id = $1', [marina.id])
    const left = await pool.query('SELECT count(*)::int AS n FROM users WHERE id = $1', [marina.id])
    check('restauração: dados do spec removidos', left.rows[0].n === 0)
  } finally {
    await pool.end()
  }
}

const rows = page => page.getByTestId('admin-booking-row')
const countText = page => page.getByTestId('admin-bookings-count').innerText()
const params = page => new URL(page.url()).searchParams
const fieldInput = (page, testID) => page.getByTestId(testID).filter({ visible: true }).first()

async function waitRows(page, expected) {
  await page.waitForFunction(
    ([n]) => document.querySelectorAll('[data-testid="admin-booking-row"]').length === n
      && !document.querySelector('[data-testid="admin-bookings-updating"]'),
    [expected],
    { timeout: 20000 },
  ).then(() => true, () => false)
  return rows(page).count()
}

async function rowTexts(page, testID) {
  return page.locator(`[data-testid="admin-booking-row"] [data-testid="${testID}"]`).allInnerTexts()
}

async function openSection(page) {
  const tab = page.getByTestId('admin-section-bookings-nav').filter({ visible: true }).first()
  await tab.scrollIntoViewIfNeeded()
  await tab.click()
  await page.getByTestId('admin-bookings').waitFor({ timeout: 20000 })
}

async function noOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

/** Ações de alterar que não podem existir na consulta (D10). */
const FORBIDDEN = /cancelar|reagendar|confirmar|concluir|iniciar|recusar|aceitar|alterar status|mudar status|trocar status|editar|excluir/i

async function forbiddenButtons(page) {
  const names = await page.getByRole('button').evaluateAll(nodes => nodes
    .filter(node => node.offsetParent !== null)
    .map(node => (node.getAttribute('aria-label') || node.innerText || '').trim()))
  return names.filter(name => FORBIDDEN.test(name))
}

async function typeDate(page, testID, text) {
  const input = fieldInput(page, testID)
  // Seleciona e digita por cima: apagar o campo antes tiraria o limite do filtro (campo vazio não filtra).
  await input.click()
  await input.press('Control+A')
  await input.pressSequentially(text, { delay: 15 })
}

async function narrow(browser, size, label) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.setViewportSize(size)
  await loginAdmin(page)
  await openSection(page)
  check(`AC-01 ${label}: lista carregada`, await waitRows(page, PAGE_SIZE) === PAGE_SIZE)
  check(`AC-ui ${label}: sem rolagem horizontal na lista`, await noOverflow(page) <= 0)
  const rowBox = await rows(page).first().boundingBox()
  check(`AC-ui ${label}: linha cabe na largura`, rowBox && rowBox.x >= 0 && rowBox.x + rowBox.width <= size.width + 1, JSON.stringify(rowBox))
  const price = await rows(page).first().getByTestId('admin-booking-row-price').boundingBox()
  check(`AC-ui ${label}: valor dentro da linha`, price && rowBox && price.x + price.width <= rowBox.x + rowBox.width + 1, JSON.stringify(price))
  await shot(page, `lista-${label}`)
  await rows(page).first().scrollIntoViewIfNeeded()
  await shot(page, `lista-linhas-${label}`)
  await page.getByTestId('admin-bookings-pagination').scrollIntoViewIfNeeded()
  const pager = await page.getByTestId('admin-bookings-pagination').boundingBox()
  check(`AC-ui ${label}: paginação cabe na largura`, pager && pager.x >= 0 && pager.x + pager.width <= size.width + 1, JSON.stringify(pager))
  await shot(page, `lista-paginacao-${label}`)
  const statusChip = page.getByTestId('admin-bookings-status-cancelled')
  await statusChip.scrollIntoViewIfNeeded()
  await statusChip.click()
  check(`AC-02 ${label}: status pela linha rolável`, await page.waitForURL(url => new URL(url).searchParams.get('status') === 'cancelled', { timeout: 10000 }).then(() => true, () => false))
  await page.getByTestId('admin-bookings-status-all').scrollIntoViewIfNeeded()
  await page.getByTestId('admin-bookings-status-all').click()
  await page.getByTestId('admin-bookings').scrollIntoViewIfNeeded()

  await typeDate(page, 'admin-bookings-from', '10012025')
  await typeDate(page, 'admin-bookings-to', '05012025')
  await page.getByText('A data final não pode ser anterior à data inicial.').first().waitFor({ timeout: 5000 })
  check(`AC-mascara ${label}: erro no campo "Até" com a máscara`, await fieldInput(page, 'admin-bookings-to').inputValue() === '05/01/2025')
  check(`AC-ui ${label}: sem rolagem horizontal com erro no período`, await noOverflow(page) <= 0)
  await shot(page, `filtros-erro-${label}`)

  await page.goto(`${appUrl}/admin/atendimentos/${withPet.id}`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('admin-booking-detail').waitFor({ timeout: 30000 })
  check(`AC-03 ${label}: detalhe por URL`, await page.getByTestId('admin-booking-pet').innerText().then(text => text.includes('Josefino')))
  check(`AC-04 ${label}: detalhe sem ação de alterar`, (await forbiddenButtons(page)).length === 0)
  check(`AC-ui ${label}: sem rolagem horizontal no detalhe`, await noOverflow(page) <= 0)
  const back = await page.getByTestId('admin-booking-back').boundingBox()
  check(`AC-ui ${label}: voltar com alvo ≥ 44`, back && back.width >= 44 && back.height >= 44, JSON.stringify(back))
  await shot(page, `detalhe-${label}`)
  await page.getByTestId('admin-booking-history').scrollIntoViewIfNeeded()
  await shot(page, `detalhe-historico-${label}`)
  await page.context().close()
}

const browser = await launchBrowser()
try {
  await seed()

  // --- 1440: carregando, lista, paginação, filtros, máscara, vazio, erro e detalhe.
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    check('AC-01 "Atendimentos" no menu lateral', await page.getByTestId('admin-section-bookings-nav').filter({ visible: true }).count() === 1)

    await gateRoute(page, '**/api/v1/admin/bookings?**', { delayMs: 2500 })
    await page.getByTestId('admin-section-bookings-nav').filter({ visible: true }).first().click()
    await page.getByTestId('admin-bookings-loading').waitFor({ timeout: 10000 })
    check('AC-ui carregando: indicador com texto na área da lista, filtros utilizáveis',
      await page.getByTestId('admin-bookings-loading').innerText().then(text => text.includes('Carregando atendimentos'))
      && await fieldInput(page, 'admin-bookings-search').isEditable())
    await shot(page, 'lista-carregando-1440')
    await page.unroute('**/api/v1/admin/bookings?**')

    check('AC-01 URL da seção', new URL(page.url()).pathname === '/admin/atendimentos', page.url())
    check('AC-01 primeira página com 20 linhas', await waitRows(page, PAGE_SIZE) === PAGE_SIZE)
    check('AC-01 total e página', (await countText(page)).includes(`${TOTAL} atendimentos · página 1 de 2`), await countText(page))
    const firstRow = rows(page).first()
    for (const part of ['date', 'service', 'price', 'customer', 'provider']) {
      check(`AC-01 linha mostra ${part}`, (await firstRow.getByTestId(`admin-booking-row-${part}`).innerText()).trim().length > 0)
    }
    check('AC-01 linha mostra o status', await firstRow.getByText(/Confirmado|Aguardando confirmação|Em andamento|Concluído|Cancelado/).count() > 0)
    check('AC-01 linha mostra o valor em reais', /R\$\s?\d/.test(await firstRow.getByTestId('admin-booking-row-price').innerText()))
    const providers = new Set(await rowTexts(page, 'admin-booking-row-provider'))
    check('AC-01 pedidos de todos (seed + spec) na lista', (await rowTexts(page, 'admin-booking-row-customer')).some(text => text.includes(marina.name)), JSON.stringify([...providers]))
    // Mais recente primeiro: datas da página em ordem decrescente.
    const dates = (await rowTexts(page, 'admin-booking-row-date')).map(text => {
      const match = /(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2}):(\d{2})/.exec(text)
      return match ? `${match[3]}${match[2]}${match[1]}${match[4]}${match[5]}` : ''
    })
    check('AC-01 do mais recente para o mais antigo', dates.every(Boolean) && dates.every((value, index) => index === 0 || dates[index - 1] >= value), JSON.stringify(dates.slice(0, 8)))
    const statusColor = await firstRow.getByText(/Confirmado|Aguardando confirmação|Em andamento|Concluído|Cancelado/).first().evaluate(el => getComputedStyle(el).color)
    check('AC-ui status com cor de token', Object.values(color.feedback).includes(statusColor) || statusColor === color.text.primary, statusColor)
    check('AC-04 lista sem ação de alterar', (await forbiddenButtons(page)).length === 0, JSON.stringify(await forbiddenButtons(page)))
    await shot(page, 'lista-1440')

    // Paginação: próxima, recarregar, anterior.
    await page.getByTestId('admin-bookings-next').click()
    check('AC-01 página 2', await waitRows(page, TOTAL - PAGE_SIZE) === TOTAL - PAGE_SIZE && params(page).get('pagina') === '2', page.url())
    check('AC-01 "Próxima" desabilitada na última página', await page.getByTestId('admin-bookings-next').getAttribute('aria-disabled') === 'true')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings').waitFor({ timeout: 30000 })
    check('AC-02 página sobrevive ao recarregar', await waitRows(page, TOTAL - PAGE_SIZE) === TOTAL - PAGE_SIZE && (await countText(page)).includes('página 2 de 2'))
    await shot(page, 'lista-pagina-2-1440')
    await page.getByTestId('admin-bookings-prev').click()
    check('AC-01 volta à página 1', await waitRows(page, PAGE_SIZE) === PAGE_SIZE && !params(page).has('pagina'))

    // Status.
    await page.getByTestId('admin-bookings-status-completed').click()
    const completed = 1 + extra.filter(item => item.status === 'completed').length
    check('AC-02 filtro de status', await waitRows(page, completed) === completed && params(page).get('status') === 'completed', page.url())
    check('AC-02 só concluídos', (await rows(page).allInnerTexts()).every(text => text.includes('Concluído')))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings').waitFor({ timeout: 30000 })
    check('AC-02 status sobrevive ao recarregar', await waitRows(page, completed) === completed
      && await page.getByTestId('admin-bookings-status-completed').getAttribute('aria-checked') === 'true')
    await page.getByTestId('admin-bookings-status-all').click()
    check('AC-02 "Todos" tira o status da URL', await waitRows(page, PAGE_SIZE) === PAGE_SIZE && !params(page).has('status'))

    // Busca por nome (tutor e profissional).
    await fieldInput(page, 'admin-bookings-search').fill('marina')
    await page.waitForURL(url => new URL(url).searchParams.get('busca') === 'marina', { timeout: 10000 })
    check('AC-02 busca por nome do tutor', await waitRows(page, PAGE_SIZE) === PAGE_SIZE && params(page).get('busca') === 'marina'
      && (await countText(page)).includes(`${extra.length} atendimentos`), await countText(page))
    check('AC-02 busca: só a tutora', (await rowTexts(page, 'admin-booking-row-customer')).every(text => text.includes(marina.name)))
    await fieldInput(page, 'admin-bookings-search').fill('GROOMER de teste')
    await page.waitForURL(url => new URL(url).searchParams.get('busca') === 'GROOMER de teste', { timeout: 10000 })
    check('AC-02 busca por nome do profissional, sem diferenciar maiúsculas', await waitRows(page, PAGE_SIZE) === PAGE_SIZE
      && (await countText(page)).includes(`${TOTAL} atendimentos`), await countText(page))
    await fieldInput(page, 'admin-bookings-search').fill('marina')
    await page.waitForURL(url => new URL(url).searchParams.get('busca') === 'marina', { timeout: 10000 })
    await waitRows(page, PAGE_SIZE)

    // Período com máscara.
    await typeDate(page, 'admin-bookings-from', '01012025')
    check('AC-mascara "De" mascarado na digitação', await fieldInput(page, 'admin-bookings-from').inputValue() === '01/01/2025')
    await typeDate(page, 'admin-bookings-to', '10012025')
    check('AC-mascara "Até" mascarado na digitação', await fieldInput(page, 'admin-bookings-to').inputValue() === '10/01/2025')
    check('AC-02 período filtra (inclusive)', await waitRows(page, 10) === 10 && params(page).get('de') === '2025-01-01' && params(page).get('ate') === '2025-01-10', page.url())
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings').waitFor({ timeout: 30000 })
    check('AC-02 período e busca sobrevivem ao recarregar', await waitRows(page, 10) === 10
      && await fieldInput(page, 'admin-bookings-from').inputValue() === '01/01/2025'
      && await fieldInput(page, 'admin-bookings-to').inputValue() === '10/01/2025'
      && await fieldInput(page, 'admin-bookings-search').inputValue() === 'marina')

    // Recusas: data inexistente, fim antes do início, incompleta; nenhuma filtra.
    await typeDate(page, 'admin-bookings-to', '31022025')
    await page.getByText('Data inválida. Use uma data real no formato dd/mm/aaaa.').first().waitFor({ timeout: 5000 })
    await page.waitForTimeout(500)
    check('AC-mascara data inexistente: erro no campo e não filtra', params(page).get('ate') === '2025-01-10' && await rows(page).count() === 10
      && await fieldInput(page, 'admin-bookings-to').getAttribute('aria-invalid') === 'true')
    await typeDate(page, 'admin-bookings-to', '31122024')
    await page.getByText('A data final não pode ser anterior à data inicial.').first().waitFor({ timeout: 5000 })
    await page.waitForTimeout(500)
    check('AC-mascara fim antes do início: erro no "Até" e não filtra', params(page).get('ate') === '2025-01-10' && await rows(page).count() === 10)
    await shot(page, 'filtros-erro-1440')
    await typeDate(page, 'admin-bookings-to', '0101')
    await fieldInput(page, 'admin-bookings-search').click()
    await page.getByText('Complete a data no formato dd/mm/aaaa.').first().waitFor({ timeout: 5000 })
    check('AC-mascara data incompleta: aviso ao sair do campo', await fieldInput(page, 'admin-bookings-to').inputValue() === '01/01')
    await typeDate(page, 'admin-bookings-to', 'ab1x2')
    check('AC-mascara só dígitos entram', await fieldInput(page, 'admin-bookings-to').inputValue() === '12')
    // Colar texto já formatado não duplica as barras.
    await fieldInput(page, 'admin-bookings-to').fill('')
    await page.evaluate(() => navigator.clipboard?.writeText?.('').catch(() => {}))
    await fieldInput(page, 'admin-bookings-to').evaluate(el => {
      const data = new DataTransfer()
      data.setData('text/plain', '10/01/2025')
      el.focus()
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    if (await fieldInput(page, 'admin-bookings-to').inputValue() === '') await page.keyboard.insertText('10/01/2025')
    check('AC-mascara colar "10/01/2025" não duplica a pontuação', await fieldInput(page, 'admin-bookings-to').inputValue() === '10/01/2025')
    // Apagar sobre a barra preserva os dígitos e recua o cursor; editar no meio mantém o cursor.
    const to = fieldInput(page, 'admin-bookings-to')
    await to.evaluate(el => el.setSelectionRange(6, 6))
    await page.keyboard.press('Backspace')
    await page.waitForTimeout(100)
    const afterSlash = await to.evaluate(el => [el.value, el.selectionStart])
    check('AC-mascara apagar a barra preserva o dígito e o cursor', afterSlash[0] === '10/01/2025' && afterSlash[1] === 5, JSON.stringify(afterSlash))
    await to.evaluate(el => el.setSelectionRange(1, 1))
    await page.keyboard.press('Backspace')
    await page.keyboard.type('2')
    await page.waitForTimeout(100)
    const midEdit = await to.evaluate(el => [el.value, el.selectionStart])
    check('AC-mascara editar no meio mantém o cursor', midEdit[0] === '20/01/2025' && midEdit[1] === 1, JSON.stringify(midEdit))
    await typeDate(page, 'admin-bookings-to', '10012025')
    check('AC-02 período válido volta a filtrar', await waitRows(page, 10) === 10)

    // Detalhe: pet, endereço, valores, histórico; sem ação de alterar; recarregar e voltar mantêm os filtros.
    const listUrl = page.url()
    await rows(page).filter({ hasText: '04/01/2025' }).first().click()
    await page.getByTestId('admin-booking-detail').waitFor({ timeout: 20000 })
    check('AC-03 URL do detalhe', new URL(page.url()).pathname === `/admin/atendimentos/${withPet.id}`, page.url())
    const pet = await page.getByTestId('admin-booking-pet').innerText()
    check('AC-03 pet', pet.includes('Josefino') && pet.includes('Cão') && pet.includes('SRD'), pet)
    check('AC-03 endereço do atendimento', (await page.getByTestId('admin-booking-address').innerText()).includes(ADDRESS))
    const values = await page.getByTestId('admin-booking-values').innerText()
    check('AC-03 valores: serviço e pagamento', /R\$\s?95,50/.test(values) && values.includes('Pago'), values)
    const history = await page.getByTestId('admin-booking-history').innerText()
    check('AC-03 histórico de status', history.includes('Pedido criado') && history.includes('Pagamento confirmado') && history.includes('Atendimento concluído'), history)
    check('AC-03 sem avaliação: texto claro', (await page.getByTestId('admin-booking-review').innerText()).includes('Sem avaliação'))
    check('AC-03 pessoas', (await page.getByTestId('admin-booking-people').innerText()).includes(marina.name))
    check('AC-04 detalhe sem ação de alterar', (await forbiddenButtons(page)).length === 0, JSON.stringify(await forbiddenButtons(page)))
    check('AC-04 aviso de somente leitura', await page.getByTestId('admin-booking-readonly').isVisible())
    await shot(page, 'detalhe-1440')
    await page.getByTestId('admin-booking-history').scrollIntoViewIfNeeded()
    await shot(page, 'detalhe-valores-historico-1440')
    await page.reload({ waitUntil: 'domcontentloaded' })
    check('AC-03 detalhe abre direto pela URL', await page.getByTestId('admin-booking-detail').waitFor({ timeout: 30000 }).then(() => true, () => false))
    await page.goto(listUrl, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings').waitFor({ timeout: 30000 })
    await rows(page).first().waitFor({ timeout: 20000 })
    await rows(page).first().click()
    await page.getByTestId('admin-booking-detail').waitFor({ timeout: 20000 })
    await page.getByTestId('admin-booking-back').click()
    check('AC-02 voltar do detalhe mantém os filtros', await waitRows(page, 10) === 10 && params(page).get('busca') === 'marina' && params(page).get('de') === '2025-01-01', page.url())

    // Detalhe com avaliação (seed).
    await page.goto(`${appUrl}/admin/atendimentos/${SEED.completedWithReview}`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-booking-detail').waitFor({ timeout: 30000 })
    const review = await page.getByTestId('admin-booking-review').innerText()
    check('AC-03 avaliação, quando há', review.includes('5 de 5') && review.includes('Avaliacao ficticia'), review)
    check('AC-03 sem pet: texto claro', (await page.getByTestId('admin-booking-pet').innerText()).includes('Pedido sem pet informado'))
    await page.getByTestId('admin-booking-review').scrollIntoViewIfNeeded()
    await shot(page, 'detalhe-avaliacao-1440')

    // Detalhe inexistente e carregando.
    await page.goto(`${appUrl}/admin/atendimentos/${randomUUID()}`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-booking-error').waitFor({ timeout: 30000 })
    check('AC-ui detalhe inexistente: erro com caminho de volta', (await page.getByTestId('admin-booking-error').innerText()).includes('Atendimento não encontrado')
      && await page.getByRole('button', { name: 'Voltar para Atendimentos' }).count() > 0)
    await shot(page, 'detalhe-nao-encontrado-1440')
    await gateRoute(page, `**/api/v1/admin/bookings/${withPet.id}`, { delayMs: 2500 })
    await page.goto(`${appUrl}/admin/atendimentos/${withPet.id}`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-booking-loading').waitFor({ timeout: 30000 })
    check('AC-ui detalhe carregando: indicador com texto e voltar disponível', await page.getByTestId('admin-booking-back').isVisible())
    await shot(page, 'detalhe-carregando-1440')
    await page.getByTestId('admin-booking-detail').waitFor({ timeout: 20000 })
    await page.unroute(`**/api/v1/admin/bookings/${withPet.id}`)

    // Vazio e limpar filtros.
    await page.goto(`${appUrl}/admin/atendimentos?busca=ninguem-com-esse-nome`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings-empty').waitFor({ timeout: 30000 })
    check('AC-ui vazio com filtros: mensagem e "Limpar filtros"', (await page.getByTestId('admin-bookings-empty').innerText()).includes('Nenhum atendimento encontrado'))
    await shot(page, 'lista-vazia-1440')
    await page.getByTestId('admin-bookings-empty').getByRole('button', { name: 'Limpar filtros' }).click()
    check('AC-02 "Limpar filtros" limpa a URL e os campos', await waitRows(page, PAGE_SIZE) === PAGE_SIZE && new URL(page.url()).search === ''
      && await fieldInput(page, 'admin-bookings-search').inputValue() === '', page.url())

    // URL editada à mão com datas inválidas não filtra e mostra o erro.
    await page.goto(`${appUrl}/admin/atendimentos?de=2025-02-30`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings').waitFor({ timeout: 30000 })
    check('AC-mascara data inválida na URL: não filtra', await waitRows(page, PAGE_SIZE) === PAGE_SIZE && (await countText(page)).includes(`${TOTAL} atendimentos`))
    check('AC-mascara data inválida na URL: erro no campo', await page.getByText('Data inválida. Use uma data real no formato dd/mm/aaaa.').first().isVisible())

    // Erro de rede e nova tentativa.
    await gateRoute(page, '**/api/v1/admin/bookings?**', { fail: true })
    await page.goto(`${appUrl}/admin/atendimentos?status=cancelled`, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('admin-bookings-error').waitFor({ timeout: 60000 })
    check('AC-ui erro: mensagem e "Tentar novamente"', await page.getByTestId('admin-bookings-error').getByRole('button', { name: 'Tentar novamente' }).count() > 0)
    await shot(page, 'lista-erro-1440')
    await page.unroute('**/api/v1/admin/bookings?**')
    await page.getByTestId('admin-bookings-error').getByRole('button', { name: 'Tentar novamente' }).click()
    const cancelled = 1 + extra.filter(item => item.status === 'cancelled').length
    check('AC-ui erro: nova tentativa recupera a lista', await waitRows(page, cancelled) === cancelled)
    await page.context().close()
  }

  // --- Celular 390 e 320.
  await narrow(browser, { width: 390, height: 844 }, '390')
  await narrow(browser, { width: 320, height: 700 }, '320')
} catch (error) {
  run.fail(error)
} finally {
  await restore().catch(error => run.fail(error))
  await run.finish(browser)
}
