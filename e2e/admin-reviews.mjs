import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apiUrl, evidenceFile, fillServiceAddress, fixtures, gateRoute, launchBrowser, loginAdmin, loginTutor, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color, control } from './tokens.mjs'

// Épico 060, ticket 066 — Moderação de avaliações (D06).
// AC-01 lista e filtros · AC-02 sem edição de nota/texto · AC-03 ocultar com motivo e confirmação ·
// AC-04 perfil público, média e contagem sem a oculta · AC-05 aviso registrado · AC-06 restaurar com motivo ·
// AC-07 rastro, situação e motivo na lista · AC-ui estados e larguras 1440/390/320.
// O spec cria três avaliações próprias (ids 66x) no banco do slot e as apaga ao final; a do seed fica intacta.
const plan = '060-admin-area/066-review-moderation'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-reviews.mjs',
  evidence: evidenceFile(plan, 'admin-reviews.log'),
})
const { check } = run
const shot = (page, name, options) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`), options)

const here = path.dirname(fileURLToPath(import.meta.url))
const apiRoot = path.resolve(here, '../../API')
const require = createRequire(import.meta.url)
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))

// Ids do seed local (`API/src/scripts/seed-local.ts`) e das avaliações do spec.
const seedId = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TUTOR_ID = seedId(1)
const GROOMER_USER_ID = seedId(2)
const OFFER_ID = seedId(10)
const SEED_REVIEW = seedId(40)
const FIXTURES = [
  { booking: seedId(661), review: seedId(664), days: 9, rating: 4, comment: 'Cuidadoso com o Josefino e chegou no horário combinado.' },
  { booking: seedId(662), review: seedId(665), days: 16, rating: 2, comment: 'Atrasou quarenta minutos e não avisou pelo chat.' },
  { booking: seedId(663), review: seedId(666), days: 23, rating: 1, comment: 'Liguem para o vizinho dele no 11 99999-0000 e reclamem. Texto de teste para moderação.' },
]
const TARGET = FIXTURES[2]
const NOTE = 'Telefone de terceiro no texto.'
const RESTORE_REASON = 'O autor pediu revisão e a equipe aceitou o contexto.'
const NARROW_320 = { width: 320, height: 700 }

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const api = async (route, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${apiUrl}/api/v1${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : {} }
}
const tokenOf = async account => (await api('/auth/login', { method: 'POST', body: account })).body.token

async function insertFixtures() {
  for (const item of FIXTURES) {
    await pool.query(
      `INSERT INTO bookings(id, customer_id, provider_service_id, scheduled_at, booking_status, customer_location, completed_at)
       VALUES ($1, $2, $3, NOW() - $4 * INTERVAL '1 day', 'completed', 'Endereco ficticio para teste', NOW() - $4 * INTERVAL '1 day')
       ON CONFLICT (id) DO NOTHING`,
      [item.booking, TUTOR_ID, OFFER_ID, item.days],
    )
    await pool.query(
      `INSERT INTO reviews(id, customer_id, provider_user_id, booking_id, rating, comment, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW() - $7 * INTERVAL '1 day')
       ON CONFLICT (id) DO NOTHING`,
      [item.review, TUTOR_ID, GROOMER_USER_ID, item.booking, item.rating, item.comment, item.days],
    )
  }
}

async function removeFixtures() {
  await pool.query('DELETE FROM reviews WHERE id = ANY($1::uuid[])', [FIXTURES.map(item => item.review)])
  await pool.query('DELETE FROM bookings WHERE id = ANY($1::uuid[])', [FIXTURES.map(item => item.booking)])
}

async function publicProfile(token) {
  const profile = await api(`/providers/${OFFER_ID}/profile`, { token })
  const list = await api(`/reviews?providerId=${GROOMER_USER_ID}&limit=20`, { token })
  return {
    average: profile.body.data?.average_rating,
    count: profile.body.data?.review_count,
    ids: (list.body.data ?? []).map(review => review.id),
  }
}

/** Tutor do seed abre o perfil público do profissional pela busca (sessão nova, sem cache). */
async function openGroomerProfile(browser) {
  const tutorPage = await openPage(browser, { viewport: 'mobile' })
  await loginTutor(tutorPage)
  await tutorPage.getByRole('button', { name: 'Buscar um serviço' }).click()
  await fillServiceAddress(tutorPage, 'Avenida Paulista, São Paulo')
  await tutorPage.getByRole('button', { name: /Groomer de Teste/ }).first().click()
  await tutorPage.getByLabel('Profissional Groomer de Teste').waitFor({ timeout: 20000 })
  return tutorPage
}

async function openReviews(page) {
  const nav = page.getByTestId('admin-section-reviews-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
  await page.getByTestId('admin-reviews-provider').waitFor({ state: 'visible', timeout: 20000 })
}

const countText = page => page.getByTestId('admin-reviews-count').innerText()
async function waitCount(page, pattern) {
  await page.getByTestId('admin-reviews-count').filter({ hasText: pattern }).waitFor({ timeout: 15000 })
}

async function tallShot(page, name, height = 2600) {
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height })
  await page.waitForTimeout(300)
  await shot(page, name)
  await page.setViewportSize(size)
}

const overflowOf = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function confirmDialog(page, accept) {
  const message = new Promise(resolve => page.once('dialog', async dialog => {
    const text = dialog.message()
    if (accept) await dialog.accept()
    else await dialog.dismiss()
    resolve(text)
  }))
  await page.getByTestId('admin-review-action-confirm').click()
  return message
}

async function narrowChecks(browser, size, label) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.setViewportSize(size)
  await loginAdmin(page)
  await openReviews(page)
  await waitCount(page, /avaliações/)
  const card = page.getByTestId(`admin-review-${TARGET.review}`)
  await card.scrollIntoViewIfNeeded()
  const box = await card.boundingBox()
  check(`AC-ui ${label}: cartão cabe na largura`, box && box.x >= 0 && box.x + box.width <= size.width + 1, JSON.stringify(box))
  check(`AC-ui ${label}: lista sem rolagem horizontal`, await overflowOf(page) <= 0)
  await page.getByRole('heading', { name: 'Avaliações' }).scrollIntoViewIfNeeded()
  await shot(page, `avaliacoes-lista-${label}`)
  await tallShot(page, `avaliacoes-lista-inteira-${label}`, 3400)
  await page.getByTestId(`admin-review-${TARGET.review}-hide`).click()
  await page.getByTestId('admin-review-hide-panel').waitFor()
  await page.getByTestId('admin-review-action-confirm').click()
  check(`AC-03 ${label}: sem motivo mostra erro`, await page.getByText('Escolha o motivo.', { exact: true }).isVisible())
  for (const reason of ['offensive', 'personal_data', 'unrelated']) {
    const chip = await page.getByTestId(`admin-review-reason-${reason}`).boundingBox()
    check(`AC-ui ${label}: motivo ${reason} cabe e tem alvo ≥ ${control.touch}`, chip && chip.height >= control.touch && chip.x + chip.width <= size.width + 1, JSON.stringify(chip))
  }
  const unrelatedText = await page.getByTestId('admin-review-reason-unrelated').innerText()
  check(`AC-ui ${label}: rótulo "Conteúdo sem relação" sem corte`, await page.getByTestId('admin-review-reason-unrelated').evaluate(el => {
    const text = [...el.querySelectorAll('div')].find(node => node.textContent === 'Conteúdo sem relação')
    return Boolean(text) && text.scrollWidth <= text.clientWidth + 1
  }), unrelatedText)
  const confirmBox = await page.getByTestId('admin-review-action-confirm').boundingBox()
  check(`AC-ui ${label}: confirmar com alvo ≥ 44 e dentro da tela`, confirmBox && confirmBox.height >= 44 && confirmBox.x + confirmBox.width <= size.width + 1, JSON.stringify(confirmBox))
  check(`AC-ui ${label}: painel sem rolagem horizontal`, await overflowOf(page) <= 0)
  await page.getByTestId('admin-review-hide-panel').scrollIntoViewIfNeeded()
  await shot(page, `avaliacoes-ocultar-${label}`)
  await page.getByTestId('admin-review-action-cancel').click()
  check(`AC-03 ${label}: cancelar fecha o painel sem ocultar`, await page.getByTestId(`admin-review-${TARGET.review}-hide`).isVisible())
  await page.context().close()
}

const browser = await launchBrowser()
let adminToken
try {
  await insertFixtures()
  adminToken = await tokenOf(fixtures.admin)
  const tutorToken = await tokenOf(fixtures.tutor)
  const listed = await api('/admin/reviews', { token: adminToken })
  check('setup: API lista as quatro avaliações (seed + 3 do spec)', listed.status === 200 && listed.body.data.total === 4, JSON.stringify(listed.body.data?.total))
  const initial = await publicProfile(tutorToken)
  check('setup: perfil com média 3,0 e 4 avaliações', initial.average === 3 && initial.count === 4, JSON.stringify(initial))

  // AC-ui carregando e erro.
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    await gateRoute(page, '**/admin/reviews?**', { delayMs: 2500 })
    await page.getByTestId('admin-section-reviews-nav').filter({ visible: true }).first().click()
    await page.getByTestId('admin-reviews-loading').waitFor({ timeout: 10000 })
    check('AC-ui carregando: indicador na área da lista', await page.getByTestId('admin-reviews-loading').isVisible())
    check('AC-ui carregando: filtros já disponíveis', await page.getByRole('textbox', { name: 'Profissional' }).isEditable())
    await shot(page, 'avaliacoes-carregando-1440')
    await page.unroute('**/admin/reviews?**')
    await gateRoute(page, '**/admin/reviews?**', { fail: true })
    await page.getByRole('radio', { name: 'Nota 3' }).click()
    await page.getByTestId('admin-reviews-error').waitFor({ timeout: 15000 })
    check('AC-ui erro: mensagem e "Tentar novamente"', await page.getByTestId('admin-reviews-error').getByRole('button', { name: 'Tentar novamente' }).isVisible())
    await shot(page, 'avaliacoes-erro-1440')
    await page.unroute('**/admin/reviews?**')
    await page.getByTestId('admin-reviews-error').getByRole('button', { name: 'Tentar novamente' }).click()
    await page.getByTestId('admin-reviews-empty').waitFor({ timeout: 15000 })
    check('AC-ui erro: tentar de novo recupera (nenhuma nota 3: vazio)', await page.getByTestId('admin-reviews-empty').getByText('Nenhuma avaliação encontrada').isVisible())
    await shot(page, 'avaliacoes-vazio-1440')
    await page.context().close()
  }

  const page = await openPage(browser, { viewport: 'desktop' })
  await loginAdmin(page)
  check('AC-01 item "Avaliações" no menu do admin', await page.getByTestId('admin-section-reviews-nav').filter({ visible: true }).count() > 0)
  await openReviews(page)
  await waitCount(page, '4 avaliações')

  // AC-01: lista recente com nota, texto, autor, profissional, data e situação.
  const list = page.getByRole('list', { name: 'Avaliações encontradas' })
  check('AC-01 lista com as 4 avaliações', await list.getByRole('listitem').count() === 4)
  const ids = await list.locator('[data-testid^="admin-review-"][data-testid$="-rating"]').evaluateAll(nodes => nodes.map(node => node.dataset.testid.replace('admin-review-', '').replace('-rating', '')))
  check('AC-01 mais recente primeiro', JSON.stringify(ids) === JSON.stringify([SEED_REVIEW, ...FIXTURES.map(item => item.review)]), JSON.stringify(ids))
  const card = page.getByTestId(`admin-review-${TARGET.review}`)
  const cardText = await card.innerText()
  check('AC-01 cartão: nota, texto, autor, profissional e data', /Nota 1 de 5/.test(cardText) && cardText.includes(TARGET.comment) && /Tutor de Teste/.test(cardText) && cardText.includes(fixtures.tutor.email) && /Groomer de Teste/.test(cardText) && /Avaliado em \d{2}\/\d{2}\/\d{4}/.test(cardText), cardText)
  check('AC-07 cartão: situação visível', /Visível no perfil/.test(await page.getByTestId(`admin-review-${TARGET.review}-status`).innerText()))
  // AC-02: nada edita nota ou texto.
  check('AC-02 nenhum campo editável nem botão de editar nos cartões', await list.getByRole('textbox').count() === 0 && await list.getByRole('button', { name: /Editar/i }).count() === 0)
  await tallShot(page, 'avaliacoes-lista-1440')

  // AC-01: filtros por nota e por profissional.
  await page.getByRole('radio', { name: 'Nota 1' }).click()
  await waitCount(page, '1 avaliação com estes filtros')
  check('AC-01 filtro por nota 1 mostra só a avaliação de nota 1', await list.getByRole('listitem').count() === 1 && await card.isVisible())
  await page.getByRole('radio', { name: 'Nota 5' }).click()
  await waitCount(page, '1 avaliação com estes filtros')
  check('AC-01 filtro por nota 5 mostra a do seed', await page.getByTestId(`admin-review-${SEED_REVIEW}`).isVisible())
  const selectedColor = await page.getByTestId('admin-reviews-rating-5-box').evaluate(el => getComputedStyle(el).borderTopColor)
  check('AC-ui filtro selecionado com borda text.primary (D-04)', selectedColor === color.text.primary, selectedColor)
  await page.getByRole('radio', { name: 'Todas as notas' }).click()
  await page.getByRole('textbox', { name: 'Profissional' }).fill('ninguem-por-aqui')
  await page.getByTestId('admin-reviews-empty').waitFor({ timeout: 15000 })
  check('AC-01 filtro por profissional sem resultado: vazio', await page.getByTestId('admin-reviews-empty').isVisible())
  await page.getByRole('textbox', { name: 'Profissional' }).fill('groomer@email')
  await waitCount(page, '4 avaliações com estes filtros')
  check('AC-01 filtro por profissional (e-mail) encontra as 4', await list.getByRole('listitem').count() === 4)
  await page.getByRole('textbox', { name: 'Profissional' }).fill('')
  await waitCount(page, '4 avaliações, das mais recentes')

  // AC-03: ocultar exige motivo e confirmação.
  await page.getByTestId(`admin-review-${TARGET.review}-hide`).click()
  await page.getByTestId('admin-review-hide-panel').waitFor()
  check('AC-02 painel de ocultar não tem campo de nota nem de texto da avaliação', await page.getByTestId('admin-review-hide-panel').getByRole('textbox').count() === 1)
  await page.getByTestId('admin-review-action-confirm').click()
  check('AC-03 sem motivo: "Escolha o motivo."', await page.getByText('Escolha o motivo.', { exact: true }).isVisible())
  const errorColor = await page.getByText('Escolha o motivo.', { exact: true }).evaluate(el => getComputedStyle(el).color)
  check('AC-ui erro do motivo em feedback.error', errorColor === color.feedback.error, errorColor)
  const radios = page.getByTestId('admin-review-hide-panel').getByRole('radio')
  check('AC-03 três motivos de D06', await radios.count() === 3
    && await page.getByRole('radio', { name: 'Ofensa' }).count() === 1
    && await page.getByRole('radio', { name: 'Dado pessoal' }).count() === 1
    && await page.getByRole('radio', { name: 'Conteúdo sem relação com o atendimento' }).count() === 1)
  await page.getByRole('radio', { name: 'Dado pessoal' }).click()
  await page.getByRole('textbox', { name: 'Observação interna (opcional)' }).fill(NOTE)
  const dismissed = await confirmDialog(page, false)
  check('AC-03 confirmação descreve o efeito e o motivo', /Ocultar a avaliação de Tutor de Teste/.test(dismissed) && /Dado pessoal/.test(dismissed), dismissed)
  check('AC-03 cancelar a confirmação não oculta', (await pool.query('SELECT hidden_at FROM reviews WHERE id = $1', [TARGET.review])).rows[0].hidden_at === null)
  await page.getByTestId('admin-review-hide-panel').scrollIntoViewIfNeeded()
  await shot(page, 'avaliacoes-ocultar-1440')
  await confirmDialog(page, true)
  await page.getByTestId(`admin-review-${TARGET.review}-done`).waitFor({ timeout: 15000 })
  const doneText = await page.getByTestId(`admin-review-${TARGET.review}-done`).innerText()
  check('AC-03 aviso de sucesso', /Avaliação ocultada/.test(doneText), doneText)
  await page.getByTestId(`admin-review-${TARGET.review}-hidden`).waitFor({ timeout: 15000 })
  const hiddenText = await page.getByTestId(`admin-review-${TARGET.review}-hidden`).innerText()
  check('AC-05 aviso ao autor registrado sem envio (modo local)', /Aviso ao autor registrado sem envio/.test(hiddenText), hiddenText)
  check('AC-07 situação "Oculta" e motivo na lista', /Oculta/.test(await page.getByTestId(`admin-review-${TARGET.review}-status`).innerText())
    && /Motivo: Dado pessoal/.test(await page.getByTestId(`admin-review-${TARGET.review}-hidden`).innerText()))
  check('AC-07 observação interna visível ao admin', (await page.getByTestId(`admin-review-${TARGET.review}-hidden`).innerText()).includes(NOTE))
  const stored = (await pool.query('SELECT rating, comment, hidden_reason, moderation_notice_status FROM reviews WHERE id = $1', [TARGET.review])).rows[0]
  check('AC-02/AC-03 nota e texto intactos no banco', stored.rating === TARGET.rating && stored.comment === TARGET.comment && stored.hidden_reason === 'personal_data', JSON.stringify(stored))
  check('AC-05 aviso gravado como registrado', stored.moderation_notice_status === 'logged')
  await tallShot(page, 'avaliacoes-oculta-1440')
  await page.getByRole('radio', { name: 'Ocultas' }).click()
  await waitCount(page, '1 avaliação com estes filtros')
  check('AC-07 filtro "Ocultas" mostra só a oculta', await list.getByRole('listitem').count() === 1 && await card.isVisible())
  await page.getByRole('radio', { name: 'Todas as situações' }).click()
  await waitCount(page, '4 avaliações, das mais recentes')

  // AC-07: rastro do 069.
  let trail = await api(`/admin/audit-log?target_type=review&target_id=${TARGET.review}`, { token: adminToken })
  check('AC-07 rastro registra a ocultação com motivo', trail.body.data.items[0]?.action === 'review.hide' && trail.body.data.items[0]?.reason === 'Dado pessoal', JSON.stringify(trail.body.data.items[0]))

  // AC-04: perfil público, média e contagem sem a oculta: (5 + 4 + 2) / 3 = 3,7 e 3 avaliações.
  const hiddenProfile = await publicProfile(tutorToken)
  check('AC-04 média e contagem sem a oculta (API)', hiddenProfile.average === 3.7 && hiddenProfile.count === 3, JSON.stringify(hiddenProfile))
  check('AC-04 lista pública sem a oculta (API)', !hiddenProfile.ids.includes(TARGET.review) && hiddenProfile.ids.length === 3)
  const tutorPage = await openGroomerProfile(browser)
  const header = tutorPage.getByLabel('Profissional Groomer de Teste')
  await tutorPage.getByText(FIXTURES[0].comment, { exact: true }).waitFor({ timeout: 20000 })
  check('AC-04 perfil público (tela) mostra média 3,7 e 3 avaliações', await header.getByText(/Avaliação 3,7 · 3 avaliações/).count() > 0)
  check('AC-04 perfil público (tela) sem o texto da oculta', await tutorPage.getByText(TARGET.comment).count() === 0)
  check('AC-04 perfil público (tela) com as visíveis', await tutorPage.getByText(FIXTURES[1].comment, { exact: true }).count() > 0)
  await tallShot(tutorPage, 'perfil-publico-sem-oculta-390', 2400)

  // AC-06: restaurar exige motivo.
  await page.getByTestId(`admin-review-${TARGET.review}-restore`).click()
  await page.getByTestId('admin-review-restore-panel').waitFor()
  await page.getByTestId('admin-review-action-confirm').click()
  check('AC-06 restaurar sem motivo: erro no campo', await page.getByText('Informe o motivo.', { exact: true }).isVisible())
  await page.getByRole('textbox', { name: 'Motivo' }).fill('abc')
  await page.getByTestId('admin-review-action-confirm').click()
  check('AC-06 motivo curto: erro no campo', await page.getByText('Descreva o motivo com pelo menos 5 caracteres.', { exact: true }).isVisible())
  await page.getByRole('textbox', { name: 'Motivo' }).fill(RESTORE_REASON)
  await page.getByTestId('admin-review-restore-panel').scrollIntoViewIfNeeded()
  await shot(page, 'avaliacoes-restaurar-1440')
  const restoreMessage = await confirmDialog(page, true)
  check('AC-06 confirmação de restaurar', /Restaurar a avaliação de Tutor de Teste/.test(restoreMessage), restoreMessage)
  await page.getByTestId(`admin-review-${TARGET.review}-done`).filter({ hasText: 'Avaliação restaurada' }).waitFor({ timeout: 15000 })
  check('AC-06 situação volta a "Visível no perfil"', /Visível no perfil/.test(await page.getByTestId(`admin-review-${TARGET.review}-status`).innerText()))
  check('AC-07 motivo da restauração na lista', (await page.getByTestId(`admin-review-${TARGET.review}-restored`).innerText()).includes(RESTORE_REASON))
  check('AC-06 botão "Ocultar avaliação" de volta', await page.getByTestId(`admin-review-${TARGET.review}-hide`).isVisible())
  await tallShot(page, 'avaliacoes-restaurada-1440')
  const restoredProfile = await publicProfile(tutorToken)
  check('AC-06 média e contagem voltam (3,0 e 4)', restoredProfile.average === 3 && restoredProfile.count === 4 && restoredProfile.ids.includes(TARGET.review), JSON.stringify(restoredProfile))
  await tutorPage.context().close()
  const tutorAgain = await openGroomerProfile(browser)
  await tutorAgain.getByText(FIXTURES[0].comment, { exact: true }).waitFor({ timeout: 20000 })
  check('AC-06 perfil público (tela) mostra de novo a avaliação, com média 3,0 e 4 avaliações', await tutorAgain.getByText(TARGET.comment, { exact: true }).count() > 0
    && await tutorAgain.getByLabel('Profissional Groomer de Teste').getByText(/Avaliação 3,0 · 4 avaliações/).count() > 0)
  await tutorAgain.context().close()
  trail = await api(`/admin/audit-log?target_type=review&target_id=${TARGET.review}`, { token: adminToken })
  check('AC-07 rastro com restauração e ocultação, mais recente primeiro', trail.body.data.items.map(item => item.action).join(',') === 'review.restore,review.hide' && trail.body.data.items[0].reason === RESTORE_REASON)
  await page.context().close()

  // AC-ui celular 390 e 320.
  await narrowChecks(browser, { width: 390, height: 844 }, '390')
  await narrowChecks(browser, NARROW_320, '320')
} catch (error) {
  run.fail(error)
} finally {
  // Restaura: apaga as avaliações do spec; a do seed termina visível.
  try {
    await removeFixtures()
    const seed = (await pool.query('SELECT hidden_at FROM reviews WHERE id = $1', [SEED_REVIEW])).rows[0]
    const left = (await pool.query('SELECT count(*)::int AS n FROM reviews WHERE id = ANY($1::uuid[])', [FIXTURES.map(item => item.review)])).rows[0].n
    check('restauração: avaliações do spec removidas e a do seed visível', left === 0 && seed && seed.hidden_at === null)
  } catch (error) {
    run.fail(error)
  }
  await pool.end()
  await run.finish(browser)
}
