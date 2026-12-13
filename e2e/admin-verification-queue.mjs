// Épico 060, ticket 062 — fila de validação de cadastros (seção "Cadastros" do admin).
// AC-04 fila do mais antigo para o mais novo, com tipo, data e fotos; carregando, vazio e erro
// AC-05 detalhe com cadastro, galeria e histórico · AC-06 documento só para admin, leitura no rastro
// AC-07 aprovar com confirmação · AC-08 devolver com motivo · AC-09 decisão concorrente · AC-10 rastro
// AC-ui 1440, 390 e 320 px.
// Preparação: três profissionais criados pela API pública de cadastro, com foto do documento, e
// enviados para validação. Ao final, as contas criadas são apagadas (os pedidos saem em cascata).
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync, crc32 } from 'node:zlib'
import { apiUrl, evidenceFile, gateRoute, launchBrowser, loginAdmin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color, control } from './tokens.mjs'

const plan = '060-admin-area/062-provider-verification-queue'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-verification-queue.mjs',
  evidence: evidenceFile(plan, 'admin-verification-queue.log'),
})
const { check } = run
const shot = (page, name, options) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`), options)

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const API = `${apiUrl}/api/v1`
const password = 'LocalTest#2026'
const stamp = Date.now()
const CONCURRENT = 'Outra pessoa da equipe já decidiu este pedido. A fila foi atualizada e nenhuma nova decisão foi registrada.'
const NARROW_320 = { width: 320, height: 720 }
const people = [
  { key: 'approve', name: 'Ana Fila Aprovar', email: `fila.a${stamp}@email.com`, photos: 3 },
  { key: 'return', name: 'Bruno Fila Devolver', email: `fila.b${stamp}@email.com`, photos: 0 },
  { key: 'race', name: 'Carla Fila Concorrente', email: `fila.c${stamp}@email.com`, photos: 1 },
]

/** PNG RGB simples (faixas), para a foto do documento e da galeria parecerem imagens reais na captura. */
function png(width, height, paint) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0)
    return Buffer.concat([length, body, crc])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4)
  header[8] = 8; header[9] = 2; header[10] = 0; header[11] = 0; header[12] = 0
  const rows = []
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 3)
    for (let x = 0; x < width; x += 1) row.set(paint(x, y), 1 + x * 3)
    rows.push(row)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0)),
  ])
}
const documentPhoto = png(320, 200, (x, y) => (y < 40 ? [46, 125, 110] : x > 20 && x < 100 && y > 60 && y < 170 ? [200, 200, 200] : y % 24 < 4 && x > 120 ? [90, 90, 90] : [236, 240, 232]))
const workPhoto = seed => png(160, 160, (x, y) => [(x * 3 + seed * 40) % 255, (y * 2 + 80) % 255, 150])

function cpf(seed) {
  const base = String(seed).padStart(9, '1').slice(-9).split('').map(Number)
  if (new Set(base).size === 1) base[0] = (base[0] + 1) % 10
  const digit = numbers => {
    const sum = numbers.reduce((total, value, index) => total + value * (numbers.length + 1 - index), 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  const first = digit(base)
  return [...base, first, digit([...base, first])].join('')
}

async function call(route, { token, method = 'GET', body } = {}) {
  const response = await fetch(API + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let parsed = null
  try { parsed = text ? JSON.parse(text) : null } catch { parsed = null }
  return { status: response.status, body: parsed }
}

async function login(email, pass = password) {
  const result = await call('/auth/login', { method: 'POST', body: { email, password: pass } })
  if (result.status !== 200) throw new Error(`login ${email}: ${result.status}`)
  return result.body.token
}

async function createPending(person, index) {
  const types = await call('/professional-types/public')
  const registered = await call('/auth/register', {
    method: 'POST',
    body: {
      name: person.name,
      email: person.email,
      phone_number: `+55519876${String(stamp).slice(-4)}${index}`,
      password,
      role: 'provider',
      registration: {
        document: cpf(`${stamp}`.slice(-7) + index + 3),
        experience: 'Atendo banho e tosa em domicílio há três anos, com foco em cães de pequeno porte.',
        certifications: index === 0 ? 'Curso de banho e tosa (2022).' : '',
        professional_type_ids: [types.body.data[0].id],
        attachments: [{ name: 'rg-frente.png', mime_type: 'image/png', size: documentPhoto.length, base64: documentPhoto.toString('base64'), kind: 'identity_document' }],
      },
    },
  })
  if (registered.status !== 201) throw new Error(`cadastro ${person.email}: ${registered.status} ${JSON.stringify(registered.body)}`)
  const token = await login(person.email)
  const providerId = (await pool.query('SELECT p.id FROM providers p JOIN users u ON u.id = p.user_id WHERE u.email = $1', [person.email])).rows[0].id
  for (let photo = 0; photo < person.photos; photo += 1) {
    const content = workPhoto(photo + index)
    await pool.query('INSERT INTO provider_gallery_photos(provider_id, mime_type, size, content) VALUES ($1, $2, $3, $4)', [providerId, 'image/png', content.length, content])
  }
  const sent = await call('/providers/me/verification-request', { token, method: 'POST' })
  if (sent.status !== 201) throw new Error(`envio ${person.email}: ${sent.status} ${JSON.stringify(sent.body)}`)
  const requestId = (await pool.query("SELECT id FROM provider_verification_requests WHERE provider_id = $1 AND status = 'pending'", [providerId])).rows[0].id
  return { ...person, token, providerId, requestId }
}

const button = (page, name) => page.getByRole('button', { name, exact: true }).filter({ visible: true })
const noHorizontalScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const itemIds = page => page.evaluate(() => [...document.querySelectorAll('[data-testid^="verification-item-"]')].map(el => el.getAttribute('data-testid').replace('verification-item-', '')))
const auditOf = async targetId => (await pool.query('SELECT action, kind, actor_name, target_type FROM admin_audit_log WHERE target_id = $1 ORDER BY created_at, id', [targetId])).rows

async function openQueue(page) {
  const nav = page.getByTestId('admin-section-verifications-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor({ timeout: 20000 })
}

async function openItem(page, requestId) {
  await page.getByTestId(`verification-item-${requestId}`).filter({ visible: true }).first().click()
  await page.getByTestId('verification-detail').filter({ visible: true }).first().waitFor({ timeout: 20000 })
}

async function desktopFlow(browser, created, adminToken) {
  const [approve, giveBack, race] = created
  const page = await openPage(browser, { viewport: 'desktop' })
  await loginAdmin(page)
  check('AC-04 entrada "Cadastros" no menu lateral', await page.getByTestId('admin-section-verifications-nav').filter({ visible: true }).count() === 1)
  check('AC-04 "Cadastros em análise" no Início (071: Pede sua atenção)', await page.getByTestId('admin-attention-verifications').count() === 1)

  // Carregando.
  await gateRoute(page, '**/admin/provider-verifications?status=pending', { delayMs: 1500 })
  const loading = page.getByLabel('Carregando').filter({ visible: true }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false)
  // 071: o Início já busca a fila ("Pede sua atenção"); a URL direta abre a fila sem o cache do Início.
  await page.goto(`${new URL(page.url()).origin}/admin/cadastros`)
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(() => {})
  check('AC-04 estado carregando da fila', await loading)
  await page.unroute('**/admin/provider-verifications?status=pending')
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor({ timeout: 20000 })

  // Ordem: mais antigo primeiro (o pedido do seed tem 2 dias; depois os três criados agora, em ordem).
  const ids = await itemIds(page)
  const mine = ids.filter(id => created.some(person => person.requestId === id))
  check('AC-04 fila em ordem do mais antigo para o mais novo', mine.join(',') === created.map(person => person.requestId).join(','), ids.join(','))
  const seedRequest = (await pool.query("SELECT id FROM provider_verification_requests WHERE status = 'pending' ORDER BY submitted_at LIMIT 1")).rows[0]?.id
  check('AC-04 o pedido mais antigo (seed) vem antes', ids[0] === seedRequest, `${ids[0]} ${seedRequest}`)
  const firstItem = await page.getByTestId(`verification-item-${approve.requestId}`).innerText()
  check('AC-04 item mostra nome, tipo, data do envio e fotos', firstItem.includes(approve.name) && firstItem.includes('Groomer') && /Enviado em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/.test(firstItem) && firstItem.includes('3 fotos de trabalhos'), firstItem)
  const noPhotos = await page.getByTestId(`verification-item-${giveBack.requestId}`).innerText()
  check('AC-04/D12 item sem fotos diz "Nenhuma foto de trabalhos"', noPhotos.includes('Nenhuma foto de trabalhos'), noPhotos)
  check('AC-ui fila 1440 sem rolagem horizontal', await noHorizontalScroll(page))
  await shot(page, 'fila-1440')

  // 072: busca por nome ou e-mail na fila.
  await page.getByTestId('admin-verifications-search').fill(approve.email.toUpperCase())
  await page.waitForTimeout(300)
  const searched = await itemIds(page)
  check('072 busca por e-mail (sem diferenciar maiúsculas) deixa só o pedido', searched.length === 1 && searched[0] === approve.requestId, searched.join(','))
  check('072 contagem mostra o recorte', (await page.getByTestId('admin-verifications-count').innerText()).startsWith('1 de '), await page.getByTestId('admin-verifications-count').innerText())
  await page.getByTestId('admin-verifications-search').fill('ninguém com este nome')
  check('072 busca sem resultado mostra "Limpar filtros"', await page.getByTestId('admin-verifications-no-results').isVisible())
  await shot(page, 'fila-busca-sem-resultado-1440')
  await page.getByTestId('admin-verifications-no-results').getByRole('button', { name: 'Limpar filtros' }).click()
  check('072 "Limpar filtros" traz a fila de volta', (await itemIds(page)).length === ids.length)

  // Detalhe do pedido A.
  await openItem(page, approve.requestId)
  // 071: no computador o pedido abre no painel ao lado, com a fila ainda visível e o item marcado.
  check('071 computador: pedido abre ao lado da fila', await page.getByTestId('admin-verifications-split').isVisible()
    && await page.getByTestId(`verification-item-${approve.requestId}`).filter({ visible: true }).count() === 1)
  check('071 computador: item aberto marcado como atual', await page.getByTestId(`verification-item-${approve.requestId}`).getAttribute('aria-current') === 'true')
  check('071 computador: pedido na URL', new URL(page.url()).searchParams.get('pedido') === approve.requestId, page.url())
  const detailText = await page.getByTestId('verification-registration').innerText()
  check('AC-05 detalhe mostra os dados do cadastro, com experiência e certificações', detailText.includes(approve.email) && detailText.includes('Atendo banho e tosa em domicílio') && detailText.includes('Curso de banho e tosa (2022).') && /\d{3}\.\d{3}\.\d{3}-\d{2}/.test(detailText), detailText.slice(0, 300))
  const thumbs = page.locator('[data-testid^="verification-gallery-photo-"]')
  await thumbs.nth(2).locator('img').waitFor({ timeout: 15000 })
  check('AC-05 detalhe mostra as 3 fotos da galeria', await thumbs.count() === 3)
  // 072: a miniatura abre a galeria em tela cheia, com anterior/próxima, setas e Esc.
  check('072 miniatura é botão com "Abrir foto 1 de 3"', (await thumbs.nth(0).getAttribute('aria-label') ?? '').includes('Abrir foto 1 de 3'))
  await thumbs.nth(0).click()
  const viewer = page.getByTestId('verification-gallery-viewer')
  await viewer.waitFor({ timeout: 5000 })
  check('072 galeria abre na foto clicada ("1 de 3")', (await page.getByTestId('verification-gallery-viewer-counter').innerText()) === '1 de 3')
  check('072 galeria mostra a foto grande', await page.getByTestId('verification-gallery-viewer-photo').isVisible())
  const big = await page.getByTestId('verification-gallery-viewer-photo').boundingBox()
  check('072 foto ampliada bem maior que a miniatura', big && big.height >= 400, JSON.stringify(big))
  check('072 "Foto anterior" desabilitado na primeira', await page.getByTestId('verification-gallery-viewer-prev').isDisabled() || await page.getByTestId('verification-gallery-viewer-prev').getAttribute('aria-disabled') === 'true')
  await page.waitForTimeout(1000)
  await shot(page, 'galeria-1440')
  await page.getByTestId('verification-gallery-viewer-next').click()
  check('072 "Próxima foto" avança para "2 de 3"', (await page.getByTestId('verification-gallery-viewer-counter').innerText()) === '2 de 3')
  await page.keyboard.press('ArrowRight')
  check('072 seta para a direita avança para "3 de 3"', (await page.getByTestId('verification-gallery-viewer-counter').innerText()) === '3 de 3')
  await page.keyboard.press('ArrowLeft')
  check('072 seta para a esquerda volta para "2 de 3"', (await page.getByTestId('verification-gallery-viewer-counter').innerText()) === '2 de 3')
  await page.getByTestId('verification-gallery-viewer-thumb-0').click()
  check('072 miniatura da faixa leva à foto ("1 de 3")', (await page.getByTestId('verification-gallery-viewer-counter').innerText()) === '1 de 3')
  await page.keyboard.press('Escape')
  check('072 Esc fecha a galeria', await viewer.waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false))
  const history = await page.getByTestId('verification-history').innerText()
  check('AC-05 detalhe mostra o histórico de pedidos', history.includes('Em análise') && history.includes('Este pedido'), history)
  const documentId = (await pool.query("SELECT id FROM provider_registration_attachments WHERE provider_id = $1 AND kind = 'identity_document'", [approve.providerId])).rows[0].id
  check('AC-06 abrir o detalhe não grava leitura do documento', (await auditOf(documentId)).length === 0)
  await shot(page, 'detalhe-1440')

  await page.getByTestId('verification-open-document').click()
  await page.getByTestId('verification-document-image').waitFor({ timeout: 15000 })
  check('AC-06 admin vê a foto do documento', await page.getByTestId('verification-document-image').isVisible())
  await page.waitForTimeout(300)
  const reads = await auditOf(documentId)
  check('AC-06 a abertura grava uma leitura no rastro (quem, qual anexo)', reads.length === 1 && reads[0].kind === 'read' && reads[0].action === 'verification.attachment.read' && reads[0].actor_name === 'Equipe de Teste' && reads[0].target_type === 'provider_registration_attachment', JSON.stringify(reads))
  await page.getByTestId('verification-document-viewer').scrollIntoViewIfNeeded()
  await shot(page, 'documento-1440')
  const tutorToken = await login('tutor@email.com', 'admin')
  const groomerToken = await login('groomer@email.com', 'admin')
  const documentRoute = `/admin/provider-verifications/${approve.requestId}/attachments/${documentId}`
  const denied = [(await call(documentRoute, { token: tutorToken })).status, (await call(documentRoute, { token: groomerToken })).status, (await call(documentRoute, { token: approve.token })).status]
  check('AC-06 tutor e profissional (inclusive o dono) recebem 403 no documento', denied.every(status => status === 403), denied.join(','))
  check('AC-06 os 403 não gravam leitura', (await auditOf(documentId)).length === 1)

  // AC-07: aprovar pede confirmação.
  await button(page, 'Aprovar cadastro').click()
  await page.getByTestId('verification-approve-confirm').waitFor()
  check('AC-07 aprovar pede confirmação', (await page.getByTestId('verification-approve-confirm').innerText()).includes('selo Verificado'))
  check('AC-07 nada é gravado antes de confirmar', (await call(`/admin/provider-verifications/${approve.requestId}`, { token: adminToken })).body.data.request.status === 'pending')
  await page.getByTestId('verification-decision').scrollIntoViewIfNeeded()
  await shot(page, 'aprovar-confirmacao-1440')
  await button(page, 'Cancelar').click()
  check('AC-07 cancelar volta às ações', await button(page, 'Aprovar cadastro').count() === 1)
  await button(page, 'Aprovar cadastro').click()
  await button(page, 'Confirmar aprovação').click()
  await page.getByTestId('verification-notice-success').waitFor({ timeout: 15000 })
  const verified = (await pool.query('SELECT is_verified FROM providers WHERE id = $1', [approve.providerId])).rows[0].is_verified
  check('AC-07 aprovar concede o selo', verified === true)
  check('AC-07 o detalhe mostra "Aprovado" e esconde as ações', await page.getByText('Aprovado', { exact: true }).filter({ visible: true }).count() > 0 && await button(page, 'Aprovar cadastro').count() === 0)
  const approveTrail = await auditOf(approve.requestId)
  check('AC-10 aprovar grava no rastro', approveTrail.length === 1 && approveTrail[0].action === 'verification.approve', JSON.stringify(approveTrail))
  await shot(page, 'aprovado-1440')
  await button(page, 'Voltar para a fila').click()
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor()
  await page.waitForTimeout(500)
  check('AC-07 o pedido aprovado sai da fila', !(await itemIds(page)).includes(approve.requestId))

  // AC-08: devolver exige motivo.
  await openItem(page, giveBack.requestId)
  check('D12 detalhe sem fotos explica que a quantidade não bloqueia', (await page.getByTestId('verification-gallery').innerText()).includes('não impede a validação'))
  check('AC-05 certificações vazias aparecem como opcionais', (await page.getByTestId('verification-registration').innerText()).includes('Não informadas (opcional)'))
  await button(page, 'Devolver com motivo').click()
  await page.getByTestId('verification-return-form').waitFor()
  await button(page, 'Devolver cadastro').click()
  check('AC-08 sem motivo, a devolução não avança', await page.getByText('Informe o motivo da devolução.', { exact: true }).isVisible() && (await call(`/admin/provider-verifications/${giveBack.requestId}`, { token: adminToken })).body.data.request.status === 'pending')
  await page.getByTestId('verification-decision').scrollIntoViewIfNeeded()
  await shot(page, 'devolver-sem-motivo-1440')
  const reasonField = page.getByRole('textbox', { name: 'Motivo da devolução' })
  await reasonField.fill('a'.repeat(510))
  check('AC-08 motivo limitado a 500 caracteres', (await reasonField.inputValue()).length === 500)
  await reasonField.fill('A foto do documento está cortada. Envie a frente inteira do RG.')
  await button(page, 'Devolver cadastro').click()
  await page.getByTestId('verification-notice-success').waitFor({ timeout: 15000 })
  const reg = (await pool.query('SELECT status FROM provider_registrations WHERE provider_id = $1', [giveBack.providerId])).rows[0].status
  const situation = await call('/providers/me/verification', { token: giveBack.token })
  check('AC-08 devolver reabre a edição do profissional (cadastro em rascunho, motivo visível a ele)', reg === 'draft' && situation.body.data.status === 'changes_requested' && situation.body.data.reason === 'A foto do documento está cortada. Envie a frente inteira do RG.', `${reg} ${JSON.stringify(situation.body.data)}`)
  const returnTrail = await auditOf(giveBack.requestId)
  check('AC-10 devolver grava no rastro com o motivo', returnTrail.length === 1 && returnTrail[0].action === 'verification.return', JSON.stringify(returnTrail))
  check('AC-08 histórico mostra a devolução e o motivo', (await page.getByTestId('verification-history').innerText()).includes('Motivo: A foto do documento está cortada.'))
  await shot(page, 'devolvido-1440')
  await button(page, 'Voltar para a fila').click()
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor()
  await page.waitForTimeout(500)
  check('AC-08 o pedido devolvido sai da fila', !(await itemIds(page)).includes(giveBack.requestId))

  // 072: filtro de situação mostra aprovados e devolvidos.
  await page.getByTestId('admin-verifications-status-approved').click()
  await page.getByTestId(`verification-item-${approve.requestId}`).waitFor({ timeout: 10000 })
  check('072 "Aprovados" lista o pedido aprovado, com a situação', (await page.getByTestId(`verification-item-${approve.requestId}`).innerText()).includes('Aprovado'))
  await shot(page, 'filtro-aprovados-1440')
  await page.getByTestId('admin-verifications-status-changes_requested').click()
  await page.getByTestId(`verification-item-${giveBack.requestId}`).waitFor({ timeout: 10000 })
  check('072 "Devolvidos" lista o pedido devolvido', (await page.getByTestId(`verification-item-${giveBack.requestId}`).innerText()).includes('Devolvido'))
  await page.getByTestId('admin-verifications-status-pending').click()
  await page.waitForTimeout(500)

  // AC-09: outra pessoa decide enquanto o detalhe está aberto.
  await openItem(page, race.requestId)
  const other = await call(`/admin/provider-verifications/${race.requestId}/approve`, { token: adminToken, method: 'POST' })
  check('AC-09 preparação: outra decisão gravada pela API', other.status === 200)
  await button(page, 'Aprovar cadastro').click()
  await button(page, 'Confirmar aprovação').click()
  await page.getByTestId('verification-notice-warning').waitFor({ timeout: 15000 })
  check('AC-09 a tela avisa que outra pessoa decidiu', (await page.getByTestId('verification-notice-warning').innerText()).includes(CONCURRENT))
  await page.getByText('Aprovado', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 10000 })
  check('AC-09 o detalhe se atualiza e não permite segunda decisão', await button(page, 'Aprovar cadastro').count() === 0 && await button(page, 'Devolver com motivo').count() === 0)
  check('AC-09 nenhuma segunda decisão gravada', (await auditOf(race.requestId)).length === 1 && (await pool.query('SELECT count(*)::int AS n FROM provider_verification_requests WHERE provider_id = $1', [race.providerId])).rows[0].n === 1)
  await page.getByTestId('verification-decision').scrollIntoViewIfNeeded()
  await shot(page, 'decisao-concorrente-1440')
  await button(page, 'Voltar para a fila').click()
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor()
  await page.waitForTimeout(500)
  check('AC-09 a fila atualizada não mostra o pedido decidido por outra pessoa', !(await itemIds(page)).includes(race.requestId))

  // Vazio e erro com nova tentativa (respostas simuladas só nesta tela).
  await page.route('**/admin/provider-verifications?status=pending', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }))
  await page.reload()
  await page.getByTestId('admin-verifications-empty').filter({ visible: true }).first().waitFor({ timeout: 20000 })
  check('AC-04 estado vazio "Nenhum cadastro em análise"', await page.getByText('Nenhum cadastro em análise', { exact: true }).isVisible())
  await shot(page, 'fila-vazia-1440')
  await page.unroute('**/admin/provider-verifications?status=pending')
  await page.route('**/admin/provider-verifications?status=pending', route => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Algo inesperado aconteceu.' }) }))
  await page.reload()
  await button(page, 'Tentar novamente').first().waitFor({ timeout: 20000 })
  check('AC-04 estado de erro com nova tentativa', await page.getByText('Algo deu errado', { exact: true }).isVisible())
  await shot(page, 'fila-erro-1440')
  await page.unroute('**/admin/provider-verifications?status=pending')
  await button(page, 'Tentar novamente').first().click()
  await page.getByTestId('admin-verifications').filter({ visible: true }).first().waitFor({ timeout: 20000 })
  check('AC-04 nova tentativa recarrega a fila', await page.getByTestId(`verification-item-${seedRequest}`).count() === 1)
  await page.context().close()
}

async function narrowFlow(browser, size, label, seedRequest) {
  const page = await openPage(browser, { viewport: 'mobile' })
  if (size) await page.setViewportSize(size)
  await loginAdmin(page)
  await openQueue(page)
  await page.getByTestId(`verification-item-${seedRequest}`).waitFor({ timeout: 15000 })
  check(`AC-ui fila ${label} sem rolagem horizontal`, await noHorizontalScroll(page))
  await shot(page, `fila-${label}`)
  await openItem(page, seedRequest)
  check(`AC-ui detalhe ${label} sem rolagem horizontal`, await noHorizontalScroll(page))
  const back = await page.getByTestId('verification-back').boundingBox()
  check(`AC-ui voltar ${label} com alvo de toque >= ${control.touch}px`, back && back.width >= control.touch && back.height >= control.touch, JSON.stringify(back))
  const approveButton = button(page, 'Aprovar cadastro')
  const box = await approveButton.boundingBox()
  check(`AC-ui botão aprovar ${label} cabe na largura`, box && box.x >= 0 && box.x + box.width <= (size?.width ?? 390) + 1 && box.height >= control.touch, JSON.stringify(box))
  const background = await approveButton.evaluate(el => getComputedStyle(el.querySelector('div') ?? el).backgroundColor)
  check(`AC-ui botão aprovar ${label} usa a cor primária do token`, background === color.action.primary, background)
  await shot(page, `detalhe-${label}`)
  await page.getByTestId('verification-open-document').scrollIntoViewIfNeeded()
  await page.getByTestId('verification-open-document').click()
  await page.getByTestId('verification-document-image').waitFor({ timeout: 15000 })
  await page.getByTestId('verification-document-viewer').scrollIntoViewIfNeeded()
  await shot(page, `documento-${label}`)
  await button(page, 'Devolver com motivo').scrollIntoViewIfNeeded()
  await button(page, 'Devolver com motivo').click()
  await page.getByTestId('verification-return-form').scrollIntoViewIfNeeded()
  check(`AC-ui formulário de devolução ${label} sem rolagem horizontal`, await noHorizontalScroll(page))
  await shot(page, `devolver-${label}`)
  await button(page, 'Cancelar').click()
  await page.getByTestId('verification-history').scrollIntoViewIfNeeded()
  await shot(page, `historico-${label}`)
  await page.context().close()
}

let browser
const created = []
try {
  const adminToken = await login('admin@email.com', 'admin')
  for (const [index, person] of people.entries()) created.push(await createPending(person, index))
  browser = await launchBrowser()
  await desktopFlow(browser, created, adminToken)
  const seedRequest = (await pool.query("SELECT id FROM provider_verification_requests WHERE status = 'pending' ORDER BY submitted_at LIMIT 1")).rows[0].id
  await narrowFlow(browser, null, '390', seedRequest)
  await narrowFlow(browser, NARROW_320, '320', seedRequest)
} catch (error) {
  run.fail(error)
} finally {
  await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [people.map(person => person.email)]).catch(error => run.fail(error))
  await pool.end().catch(() => {})
  await run.finish(browser)
}
