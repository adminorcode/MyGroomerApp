import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  apiUrl, evidenceFile, fillServiceAddress, fixtures, gateRoute, launchBrowser, loginAdmin, loginProfessional,
  loginTutor, openPage, saveScreenshot, startRun,
} from './harness.mjs'
import { color, control } from './tokens.mjs'

// Épico 060, ticket 067 — Denúncias (D07).
// AC-01 denunciar pelo detalhe do atendimento (tutor e profissional) e pelo perfil público ·
// AC-02 categoria e texto obrigatórios, fotos opcionais, confirmação sem prazo · AC-03 o denunciado não vê ·
// AC-04 fila com maus-tratos no topo · AC-05 detalhe, arquivar, concluir, suspensão cautelar ·
// AC-06 relato e fotos preservados · AC-07 rastro · AC-ui estados e larguras 1440/390/320.
// Restaura ao final: reativa o profissional suspenso, apaga as denúncias do slot (TRUNCATE, o único
// caminho que o gatilho aceita) e os atendimentos criados pelo spec.
const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const plan = process.env.E2E_EVIDENCE_PLAN || '060-admin-area/067-abuse-reports'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/abuse-reports.mjs',
  evidence: evidenceFile(plan, 'abuse-reports.log'),
})
const { check } = run
const shot = (page, name, options) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`), options)
const NARROW_320 = { width: 320, height: 700 }

// Seed local (`API/src/scripts/seed-local.ts`): tutor id(1), profissional id(2), oferta id(10), pet id(60).
const seedId = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TUTOR_ID = seedId(1)
const GROOMER_ID = seedId(2)
const LOCATION_DONE = 'Endereço e2e 067 atendimento concluído'
const LOCATION_OPEN = 'Endereço e2e 067 pedido aberto'
const doneBookingId = randomUUID()
const openBookingId = randomUUID()
const OPEN_DAYS = 4

const PROFILE_TEXT = 'O perfil promete atendimento veterinário, mas o profissional disse que não é veterinário.'
const BOOKING_TEXT = 'Durante o banho, o profissional puxou o Josefino pela coleira com força e ele voltou mancando.'
const SUSPEND_REASON = 'Suspensão cautelar até a apuração do relato de maus-tratos.'
const CONCLUDE_REASON = 'Caso apurado com o tutor e comunicado às autoridades.'
const ARCHIVE_REASON = 'Sem elementos para apurar além do relato.'
const REACTIVATE_REASON = 'Fim do teste e2e do ticket 067.'

// PNG 1x1 válido para o anexo (mesmas conferências da galeria do perfil).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const scratch = mkdtempSync(path.join(tmpdir(), 'mg-067-'))
const pngPath = path.join(scratch, 'evidencia.png')
writeFileSync(pngPath, PNG)

const api = async (route, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${apiUrl}/api/v1${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let parsed = {}
  try { parsed = text ? JSON.parse(text) : {} } catch { parsed = { raw: text } }
  return { status: response.status, body: parsed }
}
const tokenOf = async account => (await api('/auth/login', { method: 'POST', body: account })).body.token
const overflowOf = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const reportsInDb = async () => (await pool.query(
  `SELECT r.id, r.target_type, r.category, r.reporter_id, r.reported_user_id, r.booking_id, r.description, r.status,
     (SELECT count(*)::int FROM abuse_report_photos p WHERE p.report_id = r.id) AS photos
   FROM abuse_reports r ORDER BY r.created_at`,
)).rows

/** Captura a tela inteira de conteúdo rolável: aumenta a altura da janela só para a foto. */
async function tallShot(page, name, height = 2400) {
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height })
  await page.waitForTimeout(300)
  await shot(page, name)
  await page.setViewportSize(size)
}

async function openReportSheet(page) {
  const open = page.getByTestId('report-open').filter({ visible: true }).first()
  await open.scrollIntoViewIfNeeded()
  await open.click()
  await page.getByTestId('report-sheet').waitFor({ timeout: 10000 })
}

async function attachPhoto(page) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }),
    page.getByTestId('report-add-photo').click(),
  ])
  await chooser.setFiles(pngPath)
  await page.getByTestId('report-photo-0').waitFor({ timeout: 10000 })
}

async function openTutorBooking(page) {
  await page.getByText('Agendamentos', { exact: true }).first().click()
  await page.getByRole('button').filter({ has: page.getByText(LOCATION_DONE, { exact: true }) }).first().click()
  await page.getByTestId('report-open').waitFor({ timeout: 20000 })
}

function openRequestCard(page) {
  const when = new Date(Date.now() + OPEN_DAYS * 86400000)
  const day = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric' }).format(when)
  const month = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long' }).format(when)
  return page.getByRole('button', { name: /^Abrir ficha de Josefino,/ }).filter({ hasText: `${day} de ${month}` }).first()
}

async function openReports(page) {
  const nav = page.getByTestId('admin-section-reports-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
}

async function confirmDialog(page, accept = true) {
  const message = new Promise(resolve => page.once('dialog', async dialog => {
    const text = dialog.message()
    if (accept) await dialog.accept()
    else await dialog.dismiss()
    resolve(text)
  }))
  await page.getByTestId('admin-report-action-confirm').click()
  return message
}

async function decide(page, button, reason) {
  await page.getByTestId(button).click()
  await page.getByRole('textbox', { name: /Motivo/ }).fill(reason)
  const dialogText = await confirmDialog(page)
  await page.getByTestId('admin-report-action-done').waitFor({ timeout: 15000 })
  return dialogText
}

let browser
let guarded = false
let adminToken
try {
  const database = new URL(process.env.DATABASE_URL)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) || !/^\/mygroomer_e2e(?:_[1-9]\d?)?$/.test(database.pathname)) {
    throw new Error('Recusando banco fora do e2e')
  }
  guarded = true
  // Atendimento concluído (o tutor denuncia por ele) e pedido aberto (o profissional abre o detalhe).
  await pool.query(
    `INSERT INTO bookings(id, customer_id, provider_service_id, scheduled_at, booking_status, customer_location, pet_id, service_price, duration_minutes, completed_at) VALUES
     ($1, $3, $4, NOW() - INTERVAL '3 days', 'completed', $5, $6, 80, 40, NOW() - INTERVAL '3 days'),
     ($2, $3, $4, date_trunc('hour', NOW()) + INTERVAL '${OPEN_DAYS} days', 'pending_confirmation', $7, $6, 80, 40, NULL)`,
    [doneBookingId, openBookingId, TUTOR_ID, seedId(10), LOCATION_DONE, seedId(60), LOCATION_OPEN],
  )
  adminToken = await tokenOf(fixtures.admin)
  check('setup: nenhuma denúncia no slot antes do spec', (await reportsInDb()).length === 0)

  browser = await launchBrowser()

  // --- Equipe: carregando, erro e vazio (1440) ---
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    check('AC-04 menu do admin tem a seção Denúncias', await page.getByTestId('admin-section-reports-nav').filter({ visible: true }).first().isVisible())
    await gateRoute(page, '**/api/v1/admin/reports?**', { delayMs: 2500 })
    // O Início já busca as denúncias abertas: abre a seção pela URL, com o cache vazio.
    await page.goto(`${new URL(page.url()).origin}/admin/denuncias`)
    await page.getByTestId('admin-reports-loading').waitFor({ timeout: 10000 })
    check('AC-ui carregando: indicador enquanto a fila responde', await page.getByTestId('admin-reports-loading').isVisible())
    await shot(page, 'equipe-carregando-1440')
    await page.unroute('**/api/v1/admin/reports?**')
    await gateRoute(page, '**/api/v1/admin/reports?**', { fail: true })
    await page.getByTestId('admin-reports-tab-archived').click()
    await page.getByTestId('admin-reports-error').waitFor({ timeout: 15000 })
    const retry = page.getByTestId('admin-reports-error').getByRole('button', { name: 'Tentar novamente' })
    check('AC-ui erro: mensagem e "Tentar novamente"', await retry.isVisible())
    await shot(page, 'equipe-erro-1440')
    await page.unroute('**/api/v1/admin/reports?**')
    await page.getByTestId('admin-reports-tab-open').click()
    await retry.click().catch(() => {})
    await page.getByTestId('admin-reports-empty').waitFor({ timeout: 15000 })
    check('AC-ui vazio: fila sem denúncias abertas', await page.getByText('Nenhuma denúncia aberta', { exact: true }).isVisible())
    await shot(page, 'equipe-vazio-1440')
    await page.context().close()
  }

  // --- Tutor: perfil público (390), denúncia de conduta, sem escolha de alvo ---
  {
    const page = await openPage(browser, { viewport: 'mobile' })
    await loginTutor(page)
    await page.getByRole('button', { name: 'Buscar um serviço' }).click()
    await fillServiceAddress(page, 'Avenida Paulista, São Paulo')
    await page.getByRole('button', { name: /Groomer de Teste/ }).first().click()
    await page.getByText('Regras de atendimento', { exact: true }).waitFor({ timeout: 20000 })
    const open = page.getByTestId('report-open')
    await open.scrollIntoViewIfNeeded()
    check('AC-01 perfil público: ação "Denunciar" com rótulo acessível', await page.getByRole('button', { name: 'Denunciar Groomer de Teste' }).isVisible())
    check('AC-01 perfil público: "Agendar serviço" continua no rodapé', await page.getByRole('button', { name: 'Agendar serviço' }).isVisible())
    await shot(page, 'tutor-perfil-acao-390')
    await openReportSheet(page)
    check('AC-01 perfil público: folha "Denunciar profissional"', await page.getByRole('dialog', { name: 'Denunciar profissional' }).isVisible())
    check('AC-01 perfil público: sem escolha de alvo (a conta do profissional)', await page.getByTestId('report-target-booking').count() === 0)
    await page.getByTestId('report-category-conduct').click()
    await page.getByRole('textbox', { name: /O que aconteceu/ }).fill(PROFILE_TEXT)
    await page.getByTestId('report-submit').click()
    await page.getByTestId('report-sent').waitFor({ timeout: 20000 })
    check('AC-02 perfil público: confirmação recebida', await page.getByTestId('report-sent-message').isVisible())
    await page.getByTestId('report-sent-close').click()
    await page.getByTestId('report-sheet').waitFor({ state: 'hidden', timeout: 10000 })
    check('AC-02 fechar a confirmação volta ao perfil', await page.getByRole('button', { name: 'Agendar serviço' }).isVisible())
    await page.context().close()
  }

  // --- Tutor: detalhe do atendimento (390), validação, erro de rede, maus-tratos com foto ---
  {
    const page = await openPage(browser, { viewport: 'mobile' })
    await loginTutor(page)
    await openTutorBooking(page)
    check('AC-01 detalhe do tutor: ação "Denunciar" visível', await page.getByRole('button', { name: 'Denunciar este atendimento ou Groomer de Teste' }).isVisible())
    const openBox = await page.getByTestId('report-open').boundingBox()
    check('AC-ui botão "Denunciar" com alvo ≥ 44', openBox && openBox.height >= 44, JSON.stringify(openBox))
    await page.getByTestId('report-open').scrollIntoViewIfNeeded()
    await shot(page, 'tutor-detalhe-acao-390')
    await openReportSheet(page)
    const dialog = page.getByRole('dialog', { name: 'Denunciar atendimento' })
    check('AC-01 detalhe do tutor: folha "Denunciar atendimento"', await dialog.isVisible())
    check('AC-01 alvo padrão: este atendimento', await page.getByRole('radio', { name: 'Este atendimento' }).getAttribute('aria-checked') === 'true')
    check('AC-01 alvo alternativo: a conta do profissional', await page.getByRole('radio', { name: 'A conta de Groomer de Teste' }).isVisible())
    check('AC-03 aviso: o denunciado não vê a denúncia', await dialog.getByText(/não vê a denúncia nem quem denunciou/).isVisible())
    await shot(page, 'tutor-formulario-390')

    // AC-02: categoria e texto obrigatórios.
    await page.getByTestId('report-submit').click()
    check('AC-02 sem categoria: erro no grupo', await page.getByText('Escolha a categoria da denúncia.', { exact: true }).isVisible())
    check('AC-02 sem texto: erro no campo', await page.getByText('Conte o que aconteceu.', { exact: true }).isVisible())
    await page.getByRole('textbox', { name: /O que aconteceu/ }).fill('curto')
    check('AC-02 texto curto: erro com o mínimo', await page.getByText('Conte o que aconteceu com pelo menos 10 caracteres.', { exact: true }).isVisible())
    await shot(page, 'tutor-formulario-erros-390')
    check('AC-02 nada enviado com o formulário inválido', (await reportsInDb()).length === 1)

    await page.getByTestId('report-category-mistreatment').click()
    check('AC-02 categoria marcada', await page.getByRole('radio', { name: 'Maus-tratos' }).getAttribute('aria-checked') === 'true')
    check('AC-02 maus-tratos: orientação de ligar para 190', await page.getByTestId('report-mistreatment-notice').isVisible())
    await page.getByRole('textbox', { name: /O que aconteceu/ }).fill(BOOKING_TEXT)
    check('AC-02 contador do relato', await page.getByText(`${BOOKING_TEXT.length}/2000`, { exact: true }).isVisible())
    await attachPhoto(page)
    check('AC-02 foto anexada aparece na folha', await page.getByRole('img', { name: /Foto 1: evidencia\.png/ }).isVisible())
    await page.getByTestId('report-photo-remove-0').click()
    check('AC-02 foto pode ser retirada antes do envio', await page.getByTestId('report-photo-0').count() === 0)
    await attachPhoto(page)
    await shot(page, 'tutor-formulario-preenchido-390')

    // Erro de rede no envio: mensagem e nada gravado; o formulário continua preenchido.
    await gateRoute(page, '**/api/v1/reports', { fail: true })
    await page.getByTestId('report-submit').click()
    await page.getByTestId('report-error').waitFor({ timeout: 15000 })
    check('AC-ui erro no envio: aviso na folha', await page.getByTestId('report-error').isVisible())
    check('AC-ui erro no envio: relato preservado no campo', await page.getByRole('textbox', { name: /O que aconteceu/ }).inputValue() === BOOKING_TEXT)
    await shot(page, 'tutor-formulario-erro-envio-390')
    await page.unroute('**/api/v1/reports')

    await gateRoute(page, '**/api/v1/reports', { delayMs: 1500 })
    await page.getByTestId('report-submit').click()
    const field = page.getByRole('textbox', { name: /O que aconteceu/ })
    let locked = false
    for (let attempt = 0; attempt < 20 && !locked; attempt += 1) {
      locked = !(await field.isEditable().catch(() => true))
      if (!locked) await page.waitForTimeout(50)
    }
    check('AC-ui enviando: campo bloqueado durante o envio', locked)
    await page.getByTestId('report-sent').waitFor({ timeout: 20000 })
    await page.unroute('**/api/v1/reports')
    const sentText = await page.getByTestId('report-sent-message').innerText()
    check('AC-02 confirmação: a equipe vai analisar', /equipe/i.test(sentText), sentText)
    check('AC-02 confirmação: sem prazo prometido', !/\d+\s*(hora|dia|h\b)|prazo|até amanhã/i.test(sentText), sentText)
    check('AC-03 confirmação: o denunciado não é avisado', await page.getByText('Groomer de Teste não é avisado nem vê quem denunciou.', { exact: true }).isVisible())
    await shot(page, 'tutor-confirmacao-390')
    await page.getByTestId('report-sent-close').click()

    // Folha de novo: abre limpa.
    await openReportSheet(page)
    check('AC-02 nova denúncia abre o formulário limpo', await page.getByRole('textbox', { name: /O que aconteceu/ }).inputValue() === '')
    await page.getByTestId('report-close').click()
    await page.context().close()
  }

  const stored = await reportsInDb()
  const profileReport = stored.find(row => row.target_type === 'account')
  const bookingReport = stored.find(row => row.target_type === 'booking')
  check('AC-01 gravou a denúncia de conta pelo perfil', profileReport?.reporter_id === TUTOR_ID && profileReport?.reported_user_id === GROOMER_ID && profileReport?.booking_id === null, JSON.stringify(profileReport))
  check('AC-01 gravou a denúncia do atendimento com a outra parte como denunciada', bookingReport?.booking_id === doneBookingId && bookingReport?.reported_user_id === GROOMER_ID, JSON.stringify(bookingReport))
  check('AC-02 categoria, relato e foto gravados', bookingReport?.category === 'mistreatment' && bookingReport?.description === BOOKING_TEXT && bookingReport?.photos === 1)

  // --- Tutor 320: folha cabe sem rolagem horizontal ---
  {
    const page = await openPage(browser, { viewport: 'mobile' })
    await page.setViewportSize(NARROW_320)
    await loginTutor(page)
    await openTutorBooking(page)
    check('AC-ui 320 detalhe do tutor sem rolagem horizontal', await overflowOf(page) <= 0)
    await page.getByTestId('report-open').scrollIntoViewIfNeeded()
    await shot(page, 'tutor-detalhe-acao-320')
    await openReportSheet(page)
    await page.getByRole('textbox', { name: /O que aconteceu/ }).fill('Relato só para conferir o retorno aos erros.')
    await page.getByTestId('report-submit').click()
    await page.waitForTimeout(600)
    check('AC-ui 320 envio inválido volta ao erro da categoria', await page.getByText('Escolha a categoria da denúncia.', { exact: true }).isVisible()
      && await page.getByText('Escolha a categoria da denúncia.', { exact: true }).evaluate(node => { const box = node.getBoundingClientRect(); return box.top >= 0 && box.bottom <= window.innerHeight }))
    await page.getByTestId('report-category-safety').click()
    const submitBox = await page.getByTestId('report-submit').boundingBox()
    check('AC-ui 320 enviar cabe na largura com alvo ≥ 44', submitBox && submitBox.x >= 0 && submitBox.x + submitBox.width <= NARROW_320.width + 1 && submitBox.height >= control.touch, JSON.stringify(submitBox))
    check('AC-ui 320 folha sem rolagem horizontal', await overflowOf(page) <= 0)
    await shot(page, 'tutor-formulario-320')
    await page.getByTestId('report-close').click()
    await page.context().close()
  }

  // --- Profissional (390): detalhe do pedido, alvo "conta do tutor"; não vê denúncias ---
  {
    const page = await openPage(browser, { viewport: 'mobile' })
    await loginProfessional(page)
    const nav = page.getByRole('tab', { name: 'Solicitações', exact: true }).or(page.getByRole('button', { name: 'Solicitações', exact: true }))
    await nav.first().click()
    await page.getByText('Solicitações recebidas', { exact: true }).waitFor({ timeout: 15000 })
    await openRequestCard(page).click()
    await page.getByRole('button', { name: 'Ver agendamento', exact: true }).click()
    await page.getByTestId('report-open').waitFor({ timeout: 20000 })
    check('AC-01 detalhe do profissional: ação "Denunciar"', await page.getByRole('button', { name: /^Denunciar este atendimento ou / }).isVisible())
    check('AC-01 detalhe do profissional: "Aceitar" continua disponível', await page.getByRole('button', { name: 'Aceitar agendamento' }).isVisible())
    await page.getByTestId('report-open').scrollIntoViewIfNeeded()
    await shot(page, 'profissional-detalhe-acao-390')
    await openReportSheet(page)
    await page.getByTestId('report-target-account').click()
    check('AC-01 profissional escolhe denunciar a conta do tutor', await page.getByTestId('report-target-account').getAttribute('aria-checked') === 'true')
    check('AC-01 título acompanha o alvo escolhido', await page.getByRole('dialog', { name: 'Denunciar conta' }).isVisible())
    await shot(page, 'profissional-formulario-390')
    await page.getByTestId('report-close').click()
    check('AC-03 profissional não acessa a fila de denúncias', (await api('/admin/reports', { token: await tokenOf(fixtures.groomer) })).status === 403)
    check('AC-03 não há rota para o denunciado listar denúncias', (await api('/reports', { token: await tokenOf(fixtures.groomer) })).status === 404)
    await page.context().close()
  }

  // --- Equipe: larguras 390 e 320 com a fila aberta e o painel de suspensão ---
  for (const [label, size] of [['390', null], ['320', NARROW_320]]) {
    const page = await openPage(browser, { viewport: 'mobile' })
    if (size) await page.setViewportSize(size)
    const width = size?.width ?? 390
    await loginAdmin(page)
    await openReports(page)
    await page.getByTestId(`admin-reports-result-${bookingReport.id}`).waitFor({ timeout: 15000 })
    const card = await page.getByTestId(`admin-reports-result-${bookingReport.id}`).boundingBox()
    check(`AC-ui ${label} item da fila cabe na largura`, card && card.x >= 0 && card.x + card.width <= width + 1, JSON.stringify(card))
    check(`AC-ui ${label} fila sem rolagem horizontal`, await overflowOf(page) <= 0)
    await shot(page, `equipe-fila-${label}`)
    await page.getByTestId(`admin-reports-result-${bookingReport.id}`).click()
    await page.getByTestId('admin-report-decision').waitFor({ timeout: 15000 })
    check(`AC-ui ${label} detalhe sem rolagem horizontal`, await overflowOf(page) <= 0)
    await tallShot(page, `equipe-detalhe-${label}`, 3200)
    await page.getByTestId('admin-report-suspend').click()
    await page.getByTestId('admin-report-action-confirm').click()
    check(`AC-05 ${label} motivo vazio: erro no campo`, await page.getByText('Informe o motivo.', { exact: true }).isVisible())
    const confirmBox = await page.getByTestId('admin-report-action-confirm').boundingBox()
    check(`AC-ui ${label} confirmar com alvo ≥ 44 dentro da largura`, confirmBox && confirmBox.height >= control.touch && confirmBox.x + confirmBox.width <= width + 1, JSON.stringify(confirmBox))
    await page.getByTestId('admin-report-suspend-panel').scrollIntoViewIfNeeded()
    await shot(page, `equipe-suspender-${label}`)
    await page.getByTestId('admin-report-action-cancel').click()
    check(`AC-05 ${label} cancelar fecha o painel sem suspender`, await page.getByTestId('admin-report-suspend').isVisible())
    await page.context().close()
  }
  check('AC-05 nenhuma suspensão automática', (await pool.query('SELECT suspended_at FROM users WHERE id = $1', [GROOMER_ID])).rows[0].suspended_at === null)

  // --- Equipe (1440): fila, detalhe, suspensão cautelar, concluir e arquivar ---
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    await openReports(page)
    const list = page.getByRole('list', { name: 'Denúncias' })
    await list.waitFor({ timeout: 15000 })
    const ids = await list.locator('[data-testid^="admin-reports-result-"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid')))
    check('AC-04 maus-tratos no topo, mesmo sendo a mais recente', ids[0] === `admin-reports-result-${bookingReport.id}` && ids[1] === `admin-reports-result-${profileReport.id}`, JSON.stringify(ids))
    check('AC-04 contagem das abertas', await page.getByTestId('admin-reports-tab-open').getByText('Abertas (2)').isVisible())
    const top = page.getByTestId(`admin-reports-result-${bookingReport.id}`)
    check('AC-04 item mostra categoria, alvo, quem denunciou e data',
      await top.getByText('Maus-tratos', { exact: true }).isVisible()
      && await top.getByText(/^Atendimento: /).isVisible()
      && await top.getByText(/^Por Tutor de Teste/).isVisible()
      && await top.getByText(/^Enviada em /).isVisible())
    await shot(page, 'equipe-fila-1440')

    // 072: categoria e busca por nome, na API; as abas contam o recorte.
    const resultIds = () => list.locator('[data-testid^="admin-reports-result-"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid')))
    await page.getByTestId('admin-reports-category-mistreatment').click()
    await page.getByTestId('admin-reports-tab-open').getByText('Abertas (1)').waitFor({ timeout: 10000 })
    check('072 categoria "Maus-tratos" deixa só a denúncia de maus-tratos', JSON.stringify(await resultIds()) === JSON.stringify([`admin-reports-result-${bookingReport.id}`]), JSON.stringify(await resultIds()))
    await page.getByTestId('admin-reports-category-all').click()
    await page.getByTestId('admin-reports-tab-open').getByText('Abertas (2)').waitFor({ timeout: 10000 })
    await page.getByTestId('admin-reports-search').fill('ninguém com este nome')
    const noResults = await page.getByTestId('admin-reports-no-results').waitFor({ timeout: 10000 }).then(() => true, () => false)
    check('072 busca sem resultado mostra "Limpar filtros" e a aba com 0', noResults && await page.getByTestId('admin-reports-tab-open').getByText('Abertas (0)').isVisible())
    await shot(page, 'denuncias-busca-sem-resultado-1440')
    await page.getByTestId('admin-reports-search').fill('tutor de')
    await page.getByTestId('admin-reports-tab-open').getByText('Abertas (2)').waitFor({ timeout: 10000 })
    check('072 busca pelo nome de quem denunciou encontra as duas', (await resultIds()).length === 2)
    await page.getByTestId('admin-reports-clear').click()
    await page.getByTestId('admin-reports-tab-open').getByText('Abertas (2)').waitFor({ timeout: 10000 })
    check('072 "Limpar filtros" limpa a busca', await page.getByTestId('admin-reports-search').inputValue() === '')

    await top.click()
    await page.getByTestId('admin-report-decision').waitFor({ timeout: 15000 })
    check('AC-05 detalhe: relato completo', await page.getByTestId('admin-report-description').innerText() === BOOKING_TEXT)
    check('AC-05 detalhe: atendimento denunciado', await page.getByTestId('admin-report-target').getByText('Josefino', { exact: true }).isVisible())
    check('AC-05 detalhe: quem denunciou', await page.getByTestId('admin-report-reporter').getByText('Quem denunciou: Tutor de Teste', { exact: true }).isVisible())
    check('AC-05 detalhe: denunciado com outra denúncia contada', await page.getByTestId('admin-report-others').innerText() === '1 outra denúncia contra esta conta.')
    const photo = page.getByRole('img', { name: 'Foto 1 da denúncia' })
    await photo.waitFor({ timeout: 15000 })
    const loaded = await photo.evaluate(node => {
      const img = node.tagName === 'IMG' ? node : node.querySelector('img')
      return img ? img.complete && img.naturalWidth > 0 : getComputedStyle(node).backgroundImage.startsWith('url(')
    })
    check('AC-05 detalhe: foto carregada pelo cliente autenticado', loaded)
    // 072: a foto abre a galeria em tela cheia.
    await page.getByTestId('admin-report-photo-0').click()
    await page.getByTestId('admin-report-photo-viewer').waitFor({ timeout: 5000 })
    check('072 foto da denúncia abre a galeria ("1 de 1")', await page.getByTestId('admin-report-photo-viewer-counter').innerText() === '1 de 1'
      && await page.getByTestId('admin-report-photo-viewer-photo').isVisible())
    await page.waitForTimeout(1000)
    await shot(page, 'denuncia-galeria-1440')
    await page.getByTestId('admin-report-photo-viewer-close').click()
    check('072 "Fechar galeria" fecha', await page.getByTestId('admin-report-photo-viewer').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false))
    check('AC-06 detalhe: sem ação para editar ou apagar o relato', await page.getByRole('button', { name: /Editar|Apagar|Excluir/ }).count() === 0)
    await tallShot(page, 'equipe-detalhe-1440', 2600)

    // Suspensão cautelar (regra do 065), com motivo e confirmação.
    const dialogText = await decide(page, 'admin-report-suspend', SUSPEND_REASON)
    check('AC-05 confirmação cita a conta denunciada', /Groomer de Teste/.test(dialogText), dialogText)
    check('AC-05 suspensão: aviso de conclusão e de e-mail', /Conta suspensa de forma cautelar\. Aviso por e-mail/.test(await page.getByTestId('admin-report-action-done').innerText()))
    check('AC-05 suspensão: aviso da conta suspensa no detalhe', await page.getByTestId('admin-report-suspended').isVisible())
    check('AC-05 suspensão: botão de suspender some', await page.getByTestId('admin-report-suspend').count() === 0)
    check('AC-05 denúncia continua aberta depois da suspensão', await page.getByTestId('admin-report-conclude').isVisible())
    const suspendedRow = (await pool.query('SELECT suspended_at, suspension_reason FROM users WHERE id = $1', [GROOMER_ID])).rows[0]
    check('AC-05 conta do profissional suspensa com o motivo', Boolean(suspendedRow.suspended_at) && suspendedRow.suspension_reason === SUSPEND_REASON)
    await page.getByTestId('admin-report-suspended').scrollIntoViewIfNeeded()
    await shot(page, 'equipe-suspensa-1440')

    await decide(page, 'admin-report-conclude', CONCLUDE_REASON)
    check('AC-05 concluir: situação e motivo na decisão', await page.getByTestId('admin-report-decision-reason').getByText(CONCLUDE_REASON, { exact: true }).isVisible())
    check('AC-05 concluída não mostra mais ações', await page.getByTestId('admin-report-archive').count() === 0)
    const history = page.getByRole('list', { name: 'Histórico da denúncia' })
    check('AC-07 histórico com suspensão e conclusão', await history.getByText('Conta denunciada suspensa', { exact: true }).isVisible()
      && await history.getByText('Denúncia concluída', { exact: true }).isVisible())
    await tallShot(page, 'equipe-concluida-1440', 2600)

    await page.getByTestId('admin-report-back').click()
    await page.getByTestId(`admin-reports-result-${profileReport.id}`).click()
    await page.getByTestId('admin-report-decision').waitFor({ timeout: 15000 })
    check('AC-05 denúncia pelo perfil: sem atendimento', await page.getByTestId('admin-report-target').getByText('Denúncia feita pelo perfil público do profissional, sem atendimento.').isVisible())
    await decide(page, 'admin-report-archive', ARCHIVE_REASON)
    check('AC-05 arquivar: motivo na decisão', await page.getByTestId('admin-report-decision-reason').getByText(ARCHIVE_REASON, { exact: true }).isVisible())
    await page.getByTestId('admin-report-back').click()
    await page.getByTestId('admin-reports-empty').waitFor({ timeout: 15000 })
    check('AC-04 fila aberta vazia depois das decisões', await page.getByText('Nenhuma denúncia aberta', { exact: true }).isVisible())
    await page.getByTestId('admin-reports-tab-concluded').click()
    await page.getByTestId(`admin-reports-result-${bookingReport.id}`).waitFor({ timeout: 15000 })
    check('AC-04 aba Concluídas mostra a denúncia tratada', await page.getByTestId('admin-reports-tab-concluded').getByText('Concluídas (1)').isVisible())
    await shot(page, 'equipe-concluidas-1440')
    await page.context().close()
  }

  // AC-06 e AC-07 no banco: relato e foto intactos; cada decisão no rastro do alvo `abuse_report`.
  const after = await reportsInDb()
  const finalBooking = after.find(row => row.id === bookingReport.id)
  check('AC-06 relato e foto preservados', finalBooking.description === BOOKING_TEXT && finalBooking.photos === 1)
  const audit = (await pool.query(
    "SELECT target_id, action, reason FROM admin_audit_log WHERE target_type = 'abuse_report' ORDER BY created_at, id",
  )).rows
  check('AC-07 rastro: suspensão, conclusão e arquivamento', JSON.stringify(audit.map(row => [row.target_id, row.action])) === JSON.stringify([
    [bookingReport.id, 'report.abuse.suspend_account'],
    [bookingReport.id, 'report.abuse.conclude'],
    [profileReport.id, 'report.abuse.archive'],
  ]), JSON.stringify(audit))
  const userAudit = (await pool.query(
    "SELECT changes FROM admin_audit_log WHERE target_type = 'user' AND target_id = $1 AND action = 'user.account.suspend'", [GROOMER_ID],
  )).rows
  check('AC-07 rastro da conta cita a denúncia', userAudit.some(row => row.changes?.source === 'report' && row.changes?.report_id === bookingReport.id))
} catch (error) {
  run.fail(error)
} finally {
  // Restaura: reativa o profissional (se suspenso), apaga denúncias e atendimentos do spec.
  try {
    if (guarded) {
      const suspended = (await pool.query('SELECT suspended_at FROM users WHERE id = $1', [GROOMER_ID])).rows[0]?.suspended_at
      if (suspended) {
        const token = adminToken ?? await tokenOf(fixtures.admin)
        const response = await api(`/admin/users/${GROOMER_ID}/reactivate`, { method: 'POST', token, body: { reason: REACTIVATE_REASON } })
        check('limpeza: profissional reativado', response.status === 200, JSON.stringify(response.body).slice(0, 200))
      }
      await pool.query('TRUNCATE abuse_report_photos, abuse_reports')
      await pool.query('DELETE FROM bookings WHERE id = ANY($1::uuid[])', [[doneBookingId, openBookingId]])
      check('limpeza: denúncias e atendimentos do spec removidos', (await reportsInDb()).length === 0)
    }
  } catch (error) {
    run.fail(error)
  }
  rmSync(scratch, { recursive: true, force: true })
  await browser?.close().catch(() => {})
  await pool.end().catch(() => {})
  await run.finish()
}
