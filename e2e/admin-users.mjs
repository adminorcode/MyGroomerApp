import { apiUrl, evidenceFile, fixtures, gateRoute, launchBrowser, loginAdmin, loginProfessional, openLogin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Épico 060, ticket 065 — Usuários e suspensão (D05).
// AC-01 busca e resultado · AC-02 detalhe · AC-03 suspender com motivo e confirmação, login recusado,
// sessão cortada, profissional fora da busca · AC-04 pedidos abertos · AC-05 aviso registrado ·
// AC-06 reativar com motivo · AC-07 histórico · AC-ui estados e larguras 1440/390/320.
// A conta suspensa (groomer@email.com) é reativada ao final, mesmo em falha.
const plan = '060-admin-area/065-admin-users'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-users.mjs',
  evidence: evidenceFile(plan, 'admin-users.log'),
})
const { check } = run
const shot = (page, name, options) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`), options)
const NARROW_320 = { width: 320, height: 700 }
const SUSPEND_REASON = 'Conduta inadequada relatada por tutores em dois atendimentos.'
const REACTIVATE_REASON = 'Defesa por e-mail aceita pela equipe.'
// Base do profissional no seed local (`API/src/scripts/seed-local.ts`).
const GROOMER_BASE = { latitude: -23.561414, longitude: -46.655881 }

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

async function groomerInSearch(tutorToken, groomerId) {
  const query = `address=${encodeURIComponent('Avenida Paulista, 1000')}&latitude=${GROOMER_BASE.latitude}&longitude=${GROOMER_BASE.longitude}`
  const response = await api(`/providers/coverage?${query}`, { token: tutorToken })
  return response.status === 200 && response.body.data.providers.some(provider => provider.provider_id === groomerId)
}

async function openUsers(page) {
  const nav = page.getByTestId('admin-section-users-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
  await page.getByTestId('admin-users-search').waitFor({ state: 'visible', timeout: 20000 })
}

async function search(page, text) {
  const field = page.getByRole('textbox', { name: 'Buscar por nome ou e-mail' })
  await field.fill(text)
  // O contador só volta quando a pausa da digitação termina e a busca nova responde.
  await page.getByTestId('admin-users-count').filter({ hasText: `"${text}"` }).waitFor({ timeout: 15000 })
}

/** Captura a tela inteira de conteúdo rolável: aumenta a altura da janela só para a foto. */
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
  await page.getByTestId('admin-user-action-confirm').click()
  return message
}

async function narrowChecks(browser, size, label, groomerId) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.setViewportSize(size)
  await loginAdmin(page)
  await openUsers(page)
  await search(page, 'groomer@email.com')
  const card = page.getByTestId(`admin-users-result-${groomerId}`)
  const box = await card.boundingBox()
  check(`AC-ui ${label}: resultado cabe na largura`, box && box.x >= 0 && box.x + box.width <= size.width + 1, JSON.stringify(box))
  check(`AC-ui ${label}: busca sem rolagem horizontal`, await overflowOf(page) <= 0)
  await shot(page, `usuarios-busca-${label}`)
  await card.click()
  await page.getByTestId('admin-user-situation').waitFor({ timeout: 15000 })
  check(`AC-ui ${label}: detalhe sem rolagem horizontal`, await overflowOf(page) <= 0)
  await tallShot(page, `usuarios-detalhe-${label}`)
  await page.getByTestId('admin-user-suspend').click()
  await page.getByTestId('admin-user-action-confirm').click()
  check(`AC-03 ${label}: motivo vazio mostra erro no campo`, await page.getByText('Informe o motivo.', { exact: true }).isVisible())
  const confirmBox = await page.getByTestId('admin-user-action-confirm').boundingBox()
  check(`AC-ui ${label}: botão de confirmar com alvo ≥ 44`, confirmBox && confirmBox.height >= 44 && confirmBox.x + confirmBox.width <= size.width + 1, JSON.stringify(confirmBox))
  check(`AC-ui ${label}: painel sem rolagem horizontal`, await overflowOf(page) <= 0)
  await page.getByTestId('admin-user-suspend-panel').scrollIntoViewIfNeeded()
  await shot(page, `usuarios-suspender-${label}`)
  await page.getByTestId('admin-user-action-cancel').click()
  check(`AC-03 ${label}: cancelar fecha o painel sem suspender`, await page.getByTestId('admin-user-suspend').isVisible())
  await page.context().close()
}

const browser = await launchBrowser()
let adminToken
let groomerId
try {
  adminToken = await tokenOf(fixtures.admin)
  const listed = await api(`/admin/users?q=${encodeURIComponent(fixtures.groomer.email)}`, { token: adminToken })
  groomerId = listed.body.data.items[0]?.id
  check('setup: profissional do seed encontrado pela API', Boolean(groomerId))
  const tutorToken = await tokenOf(fixtures.tutor)
  const groomerDetail = (await api(`/admin/users/${groomerId}`, { token: adminToken })).body.data
  const providerId = groomerDetail.provider?.id
  check('setup: profissional aparece na busca do tutor antes da suspensão', await groomerInSearch(tutorToken, providerId))

  // AC-ui carregando e erro da busca.
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    await gateRoute(page, '**/admin/users?**', { delayMs: 2500 })
    const nav = page.getByTestId('admin-section-users-nav').filter({ visible: true }).first()
    await nav.click()
    await page.getByTestId('admin-users-loading').waitFor({ timeout: 10000 })
    check('AC-ui carregando: indicador na lista enquanto a busca responde', await page.getByTestId('admin-users-loading').isVisible())
    check('AC-ui carregando: campo de busca já disponível', await page.getByRole('textbox', { name: 'Buscar por nome ou e-mail' }).isEditable())
    await shot(page, 'usuarios-carregando-1440')
    await page.unroute('**/admin/users?**')
    await gateRoute(page, '**/admin/users?**', { fail: true })
    await page.getByRole('textbox', { name: 'Buscar por nome ou e-mail' }).fill('falha-de-rede')
    await page.getByTestId('admin-users-error').waitFor({ timeout: 15000 })
    check('AC-ui erro: mensagem e "Tentar novamente"', await page.getByTestId('admin-users-error').getByRole('button', { name: 'Tentar novamente' }).isVisible())
    await shot(page, 'usuarios-erro-1440')
    await page.unroute('**/admin/users?**')
    await page.getByTestId('admin-users-error').getByRole('button', { name: 'Tentar novamente' }).click()
    await page.getByTestId('admin-users-empty').waitFor({ timeout: 15000 })
    check('AC-ui erro: tentar de novo recupera a busca', await page.getByTestId('admin-users-empty').isVisible())
    await page.context().close()
  }

  // Sessão aberta do profissional antes da suspensão (celular).
  const groomerPage = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(groomerPage)

  const page = await openPage(browser, { viewport: 'desktop' })
  await loginAdmin(page)
  await openUsers(page)

  // AC-01: busca e resultado.
  await page.getByTestId('admin-users-count').waitFor({ timeout: 15000 })
  // 071: no computador a lista é uma tabela (linhas com o mesmo testID dos cartões do celular).
  const results = page.getByRole('table', { name: 'Contas encontradas' }).or(page.getByRole('list', { name: 'Contas encontradas' }))
  const firstList = await results.locator('[data-testid^="admin-users-result-"]').count()
  check('071 computador: contas em tabela com cabeçalho de colunas', await page.getByRole('table', { name: 'Contas encontradas' }).isVisible()
    && await page.getByRole('columnheader', { name: 'Papel' }).isVisible())
  // 071: filtros de papel e situação (parâmetros `role` e `status` da API do 065).
  const providersTotal = (await api('/admin/users?role=provider&page_size=1', { token: adminToken })).body.data.total
  const [roleRequest] = await Promise.all([
    page.waitForRequest(request => /\/admin\/users\?/.test(request.url()) && new URL(request.url()).searchParams.get('role') === 'provider', { timeout: 15000 }),
    page.getByTestId('admin-users-role-provider').click(),
  ])
  check('071 filtro de papel envia role=provider', Boolean(roleRequest))
  await page.getByTestId('admin-users-count').filter({ hasText: 'com estes filtros' }).waitFor({ timeout: 15000 })
  const providerRows = results.locator('[data-testid^="admin-users-result-"]')
  const roleTexts = await providerRows.evaluateAll(rows => rows.map(row => row.innerText))
  check('071 filtro "Profissionais": só profissionais na tabela', roleTexts.length > 0 && roleTexts.every(text => text.includes('Profissional') && !/Tutor/.test(text)), JSON.stringify(roleTexts.slice(0, 3)))
  check('071 filtro "Profissionais": contagem igual à da API', (await page.getByTestId('admin-users-count').innerText()).startsWith(providersTotal === 1 ? '1 conta' : `${providersTotal} contas`), String(providersTotal))
  await page.getByTestId('admin-users-status-suspended').click()
  await page.waitForResponse(response => /\/admin\/users\?/.test(response.url()) && new URL(response.url()).searchParams.get('status') === 'suspended', { timeout: 15000 })
  check('071 filtro "Suspensas" marcado como escolhido', await page.getByTestId('admin-users-status-suspended').getAttribute('aria-checked') === 'true')
  await shot(page, 'usuarios-filtros-1440')
  await page.getByTestId('admin-users-role-all').click()
  await page.getByTestId('admin-users-status-all').click()
  await page.getByTestId('admin-users-count').filter({ hasText: 'das mais recentes' }).waitFor({ timeout: 15000 })
  // O e-mail do admin aparece no pé do menu lateral (conta logada); na lista de contas, não.
  check('AC-01 lista inicial com contas, sem a conta admin', firstList > 0 && await results.getByText(fixtures.admin.email, { exact: true }).count() === 0, `itens ${firstList}`)
  await search(page, 'groomer@email.com')
  const groomerCard = page.getByTestId(`admin-users-result-${groomerId}`)
  check('AC-01 busca por e-mail encontra o profissional', await groomerCard.isVisible())
  const cardLabel = await groomerCard.getAttribute('aria-label')
  check('AC-01 resultado: papel, situação, validação, selo e data de cadastro', /Profissional/.test(cardLabel) && /Conta ativa/.test(cardLabel) && /Validação|Ajustes/.test(cardLabel) && /selo/i.test(cardLabel) && /Cadastro em \d{2}\/\d{2}\/\d{4}/.test(cardLabel), cardLabel)
  await search(page, 'Tutor')
  check('AC-01 busca por nome encontra o tutor', await page.getByText(fixtures.tutor.email, { exact: true }).isVisible())
  await search(page, 'zz-ninguem-aqui')
  check('AC-ui vazio: "Nenhuma conta encontrada"', await page.getByTestId('admin-users-empty').getByText('Nenhuma conta encontrada').isVisible())
  await shot(page, 'usuarios-vazio-1440')
  await search(page, 'groomer@email.com')
  await shot(page, 'usuarios-busca-1440')

  // AC-02: detalhe.
  await groomerCard.click()
  await page.getByTestId('admin-user-situation').waitFor({ timeout: 15000 })
  check('AC-02 contato: e-mail', await page.getByTestId('admin-user-email').getByText(fixtures.groomer.email).isVisible())
  for (const [id, name] of [['admin-user-provider', 'perfil profissional'], ['admin-user-services', 'serviços'], ['admin-user-area', 'área de atendimento'], ['admin-user-routine', 'rotina'], ['admin-user-bookings', 'atendimentos por status'], ['admin-user-history', 'histórico']]) {
    check(`AC-02 detalhe mostra ${name}`, await page.getByTestId(id).isVisible())
  }
  const openCount = groomerDetail.open_bookings.length
  check('AC-04 pedidos abertos listados no detalhe', openCount > 0
    // 072: no computador os pedidos abertos são uma tabela (linhas, sem contar o cabeçalho).
    ? await page.getByTestId('admin-user-open-bookings').locator('[role="listitem"], [role="row"][aria-label]').count() >= openCount
    : await page.getByTestId('admin-user-open-empty').isVisible(), `abertos ${openCount}`)
  check('072 ficha em duas colunas no computador: situação à direita dos dados', await (async () => {
    const contact = await page.getByTestId('admin-user-contact').boundingBox()
    const situation = await page.getByTestId('admin-user-situation').boundingBox()
    return contact && situation && situation.x > contact.x + contact.width - 1 && Math.abs(situation.y - contact.y) < 40
  })())
  check('072 números do topo: atendimentos e pedidos abertos', await page.getByTestId('admin-user-count-total').isVisible()
    && (await page.getByTestId('admin-user-count-open').innerText()).includes(String(openCount)))
  await shot(page, 'usuario-detalhe-1440')
  check('AC-07 histórico vazio antes da ação', await page.getByTestId('admin-user-history-empty').isVisible())
  await tallShot(page, 'usuarios-detalhe-1440')

  // AC-03: motivo obrigatório e confirmação.
  await page.getByTestId('admin-user-suspend').click()
  await page.getByTestId('admin-user-suspend-panel').waitFor()
  await page.getByTestId('admin-user-action-confirm').click()
  check('AC-03 motivo vazio: erro no campo', await page.getByText('Informe o motivo.', { exact: true }).isVisible())
  const reasonField = page.getByRole('textbox', { name: 'Motivo' })
  await reasonField.fill('abc')
  await page.getByTestId('admin-user-action-confirm').click()
  check('AC-03 motivo curto: erro no campo', await page.getByText('Descreva o motivo com pelo menos 5 caracteres.', { exact: true }).isVisible())
  const errorColor = await page.getByText('Descreva o motivo com pelo menos 5 caracteres.', { exact: true }).evaluate(el => getComputedStyle(el).color)
  check('AC-ui erro do campo em feedback.error', errorColor === color.feedback.error, errorColor)
  await reasonField.fill(SUSPEND_REASON)
  const dismissed = await confirmDialog(page, false)
  check('AC-03 confirmação pede para confirmar a suspensão', /Suspender a conta de/.test(dismissed), dismissed)
  check('AC-03 cancelar a confirmação não suspende', (await api(`/admin/users/${groomerId}`, { token: adminToken })).body.data.suspension === null)
  await page.getByTestId('admin-user-suspend-panel').scrollIntoViewIfNeeded()
  await shot(page, 'usuarios-suspender-1440')
  await confirmDialog(page, true)
  await page.getByTestId('admin-user-action-done').waitFor({ timeout: 15000 })
  check('AC-03 conta suspensa com aviso de sucesso', /Conta suspensa/.test(await page.getByTestId('admin-user-action-done').innerText()))
  check('AC-05 aviso por e-mail registrado sem envio (modo local)', /registrado sem envio/.test(await page.getByTestId('admin-user-action-done').innerText()))
  check('AC-03 motivo na situação da conta', await page.getByTestId('admin-user-suspension-reason').getByText(SUSPEND_REASON).isVisible())
  check('AC-07 histórico mostra a suspensão com motivo', /Conta suspensa/.test(await page.getByTestId('admin-user-history-0').innerText()) && (await page.getByTestId('admin-user-history-0').innerText()).includes(SUSPEND_REASON))
  check('AC-06 botão "Reativar conta" disponível', await page.getByTestId('admin-user-reactivate').isVisible())
  await tallShot(page, 'usuarios-suspensa-1440')

  // AC-03: sessão aberta cortada e login recusado; profissional fora da busca.
  await groomerPage.reload({ waitUntil: 'domcontentloaded' })
  await groomerPage.getByRole('button', { name: 'Entrar', exact: true }).waitFor({ timeout: 30000 })
  check('AC-03 sessão aberta do profissional volta ao login', await groomerPage.getByRole('button', { name: 'Entrar', exact: true }).isVisible())
  await groomerPage.getByRole('textbox', { name: 'E-mail' }).fill(fixtures.groomer.email)
  await groomerPage.getByRole('textbox', { name: 'Senha' }).fill(fixtures.groomer.password)
  await groomerPage.getByRole('button', { name: 'Entrar' }).click()
  await groomerPage.getByTestId('login-alert').waitFor({ timeout: 15000 })
  const loginAlert = await groomerPage.getByTestId('login-alert').innerText()
  check('AC-03 login recusado com mensagem clara de conta suspensa', /suspensa/.test(loginAlert) && /responda a esse e-mail/.test(loginAlert), loginAlert)
  await shot(groomerPage, 'login-conta-suspensa-390')
  check('AC-03 (D05) profissional suspenso some da busca do tutor', !(await groomerInSearch(tutorToken, providerId)))
  check('AC-04 pedidos abertos continuam como estavam', (await api(`/admin/users/${groomerId}`, { token: adminToken })).body.data.open_bookings.length === openCount)
  const listedSuspended = (await api(`/admin/users?q=${encodeURIComponent(fixtures.groomer.email)}`, { token: adminToken })).body.data.items[0]
  check('AC-01 resultado marca a conta suspensa', Boolean(listedSuspended?.suspended_at))

  // AC-06: reativar com motivo.
  await page.getByTestId('admin-user-reactivate').click()
  await page.getByTestId('admin-user-reactivate-panel').waitFor()
  await page.getByTestId('admin-user-action-confirm').click()
  check('AC-06 reativar sem motivo: erro no campo', await page.getByText('Informe o motivo.', { exact: true }).isVisible())
  await page.getByRole('textbox', { name: 'Motivo' }).fill(REACTIVATE_REASON)
  await page.getByTestId('admin-user-reactivate-panel').scrollIntoViewIfNeeded()
  await shot(page, 'usuarios-reativar-1440')
  await confirmDialog(page, true)
  await page.getByTestId('admin-user-action-done').filter({ hasText: 'Conta reativada' }).waitFor({ timeout: 15000 })
  check('AC-06 conta reativada', await page.getByTestId('admin-user-suspend').isVisible())
  check('AC-07 histórico com reativação e suspensão, mais recente primeiro', /Conta reativada/.test(await page.getByTestId('admin-user-history-0').innerText()) && /Conta suspensa/.test(await page.getByTestId('admin-user-history-1').innerText()))
  await tallShot(page, 'usuarios-reativada-1440')
  check('AC-06 profissional volta à busca do tutor', await groomerInSearch(tutorToken, providerId))
  await groomerPage.context().close()
  const again = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(again)
  check('AC-06 profissional entra de novo', await again.getByText('Agenda do profissional').isVisible())
  await again.context().close()

  // Volta para a busca pelo botão do cabeçalho.
  await page.getByTestId('admin-user-back').click()
  await page.getByTestId('admin-users-search').waitFor({ timeout: 10000 })
  check('AC-ui "Voltar para a busca" volta à lista', await page.getByTestId('admin-users-search').isVisible())
  await page.context().close()

  // AC-ui celular 390 e 320.
  await narrowChecks(browser, { width: 390, height: 844 }, '390', groomerId)
  await narrowChecks(browser, NARROW_320, '320', groomerId)
} catch (error) {
  run.fail(error)
} finally {
  // Restaura: a conta do seed nunca fica suspensa depois do spec.
  try {
    if (adminToken && groomerId) {
      const current = await api(`/admin/users/${groomerId}`, { token: adminToken })
      if (current.body.data?.suspension) {
        await api(`/admin/users/${groomerId}/reactivate`, { method: 'POST', token: adminToken, body: { reason: 'Restauração ao fim do spec e2e.' } })
      }
      const final = await api(`/admin/users/${groomerId}`, { token: adminToken })
      check('restauração: profissional do seed termina ativo', final.body.data?.suspension === null)
    }
  } catch (error) {
    run.fail(error)
  }
  await run.finish(browser)
}
