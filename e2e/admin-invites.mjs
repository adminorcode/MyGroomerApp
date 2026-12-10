import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apiUrl, appUrl, evidenceFile, fixtures, gateRoute, launchBrowser, loginAdmin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Épico 060, ticket 070 — convite de admin por e-mail (D09, D14, D15, D16).
// AC-01 lista e convite · AC-02 e-mail já cadastrado no campo · AC-03 link, senha e entrada direta; link usado,
// substituído ou cancelado sem efeito · AC-04 reenviar e cancelar · AC-05 link lido do registro local do e-mail ·
// AC-08 nenhuma ação de desativar/rebaixar · AC-mascara e-mail e senha · AC-ui estados e larguras 1440/390/320.
// Limpeza: apaga as contas e os convites criados pelo spec, mesmo em falha (o rastro é só de inserção).
const plan = '060-admin-area/070-admin-invites'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-invites.mjs',
  evidence: evidenceFile(plan, 'admin-invites.log'),
})
const { check } = run
const shot = (page, name, options) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`), options)
const NARROW_320 = { width: 320, height: 700 }
const PASSWORD = 'Equipe#2026'
const suffix = Date.now().toString(36)
const emails = {
  main: `convite-${suffix}@mygroomer.test`,
  cancelled: `cancelado-${suffix}@mygroomer.test`,
}
const INVITE_NOT_VALID = 'Este convite não vale mais. Peça um novo convite a alguém da equipe.'

const here = path.dirname(fileURLToPath(import.meta.url))
const requireApi = createRequire(path.resolve(here, '../../API/package.json'))
const { Pool } = requireApi('pg')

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
/** AC-05: o link sai do registro local do e-mail (só em LOCAL_TEST_MODE), mais recente primeiro. */
const linksOf = async (adminToken, email) => {
  const response = await api(`/admin/invites/local-outbox?email=${encodeURIComponent(email)}`, { token: adminToken })
  return response.status === 200 ? response.body.data.map(item => item.link) : []
}
const tokenOfLink = link => link.split('/convite/')[1]
/** O link do e-mail aponta para o app do slot (`CLIENT_URL`); o caminho é o mesmo em qualquer host. */
const appLink = link => `${appUrl}/convite/${tokenOfLink(link)}`

const overflowOf = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function openTeam(page) {
  const nav = page.getByTestId('admin-section-team-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
  await page.getByTestId('admin-invite-form').waitFor({ state: 'visible', timeout: 20000 })
}

/** Captura a tela inteira de conteúdo rolável: aumenta a altura da janela só para a foto. */
async function tallShot(page, name, height = 2000) {
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height })
  await page.waitForTimeout(300)
  await shot(page, name)
  await page.setViewportSize(size)
}

async function confirmDialog(page, action, accept) {
  const message = new Promise(resolve => page.once('dialog', async dialog => {
    const text = dialog.message()
    if (accept) await dialog.accept()
    else await dialog.dismiss()
    resolve(text)
  }))
  await action()
  return message
}

async function inviteByForm(page, name, email) {
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill(name)
  await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(email)
  await page.getByTestId('admin-invite-submit').click()
}

const browser = await launchBrowser()
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
let adminToken
try {
  adminToken = await tokenOf(fixtures.admin)
  check('setup: admin do seed entra pela API', Boolean(adminToken))

  // AC-ui carregando e erro da lista, com o formulário já utilizável (espera parcial).
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    await gateRoute(page, '**/api/v1/admin/invites', { delayMs: 2500 })
    await page.getByTestId('admin-section-team-nav').filter({ visible: true }).first().click()
    await page.getByTestId('admin-team-loading').waitFor({ timeout: 10000 })
    check('AC-ui carregando: indicador na área da lista', await page.getByTestId('admin-team-loading').isVisible())
    check('AC-ui carregando: formulário de convite já editável', await page.getByRole('textbox', { name: 'E-mail', exact: true }).isEditable())
    await shot(page, 'equipe-carregando-1440')
    await page.unroute('**/api/v1/admin/invites')
    await page.reload()
    await gateRoute(page, '**/api/v1/admin/invites', { fail: true })
    await page.getByTestId('admin-team-error').waitFor({ timeout: 30000 })
    check('AC-ui erro: mensagem e "Tentar novamente"', await page.getByTestId('admin-team-error').getByRole('button', { name: 'Tentar novamente' }).isVisible())
    await page.waitForTimeout(800) // fim da entrada animada do estado de erro
    await shot(page, 'equipe-erro-1440')
    await page.unroute('**/api/v1/admin/invites')
    await page.getByTestId('admin-team-error').getByRole('button', { name: 'Tentar novamente' }).click()
    await page.getByTestId('admin-team-invites-empty').waitFor({ timeout: 15000 })
    check('AC-ui erro: tentar de novo recupera a lista', await page.getByTestId('admin-team-invites-empty').isVisible())
    await page.context().close()
  }

  const page = await openPage(browser, { viewport: 'desktop' })
  await loginAdmin(page)
  await openTeam(page)
  await page.getByTestId('admin-team-invites-empty').waitFor({ timeout: 15000 })

  // AC-01: admins ativos e convites pendentes (vazio no início).
  const admins = page.getByRole('list', { name: 'Admins ativos' })
  check('AC-01 admins ativos listados', await admins.getByText(fixtures.admin.email, { exact: true }).isVisible())
  check('AC-01 vazio: nenhum convite pendente', await page.getByTestId('admin-team-invites-empty').isVisible())
  check('AC-08 sem ação de desativar ou rebaixar admin',
    await page.getByRole('button', { name: /desativar|rebaixar|remover/i }).count() === 0)
  check('AC-08 aviso de que desativar fica com o suporte técnico',
    await page.getByText('Para desativar ou rebaixar alguém da equipe, fale com o suporte técnico.').isVisible())
  await tallShot(page, 'equipe-vazio-1440')

  // AC-mascara: e-mail sem espaços e em minúsculas na digitação; formato validado no campo; nada é enviado.
  let invitePosts = 0
  page.on('request', request => {
    if (request.method() === 'POST' && /\/api\/v1\/admin\/invites$/.test(request.url())) invitePosts += 1
  })
  const emailField = page.getByRole('textbox', { name: 'E-mail', exact: true })
  await emailField.pressSequentially(' Ana @Email.com ')
  check('AC-mascara e-mail mascarado na digitação (sem espaços, minúsculas)', await emailField.inputValue() === 'ana@email.com', await emailField.inputValue())
  await emailField.fill('')
  await page.getByTestId('admin-invite-submit').click()
  check('AC-mascara nome vazio: erro no campo', await page.getByText('Informe o nome.', { exact: true }).isVisible())
  check('AC-mascara e-mail vazio: erro no campo', await page.getByText('Informe o e-mail.', { exact: true }).isVisible())
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Pessoa Convidada')
  await emailField.pressSequentially('ana@email')
  check('AC-mascara e-mail incompleto: erro no campo na digitação', await page.getByText('Informe um e-mail válido.', { exact: true }).isVisible())
  const errorColor = await page.getByText('Informe um e-mail válido.', { exact: true }).evaluate(el => getComputedStyle(el).color)
  check('AC-ui erro do campo em feedback.error', errorColor === color.feedback.error, errorColor)
  await page.getByTestId('admin-invite-submit').click()
  await page.waitForTimeout(400)
  check('AC-mascara e-mail inválido não é enviado', invitePosts === 0, String(invitePosts))
  await emailField.pressSequentially('.com')
  check('AC-mascara e-mail completo some o erro', await page.getByText('Informe um e-mail válido.', { exact: true }).count() === 0)
  await shot(page, 'equipe-email-invalido-1440')

  // AC-02: e-mail já cadastrado (tutor, profissional, admin) recusa no campo; ninguém é promovido.
  for (const account of [fixtures.tutor, fixtures.groomer, fixtures.admin]) {
    await inviteByForm(page, 'Conta Existente', account.email.toUpperCase())
    await page.getByText('Este e-mail já tem uma conta no Tio de Pet. Convide outro e-mail.', { exact: true }).waitFor({ timeout: 10000 })
    check(`AC-02 ${account.email}: aviso no campo`, true)
  }
  await shot(page, 'equipe-email-cadastrado-1440')
  const tutorLogin = await api('/auth/login', { method: 'POST', body: fixtures.tutor })
  check('AC-02 tutor continua tutor (D14)', tutorLogin.body.user?.role === 'customer', tutorLogin.body.user?.role)
  const groomerLogin = await api('/auth/login', { method: 'POST', body: fixtures.groomer })
  check('AC-02 profissional continua profissional (D14)', groomerLogin.body.user?.role === 'provider', groomerLogin.body.user?.role)

  // AC-01: convidar por nome e e-mail.
  await inviteByForm(page, 'Pessoa Convidada', emails.main)
  await page.getByTestId('admin-team-notice').waitFor({ timeout: 15000 })
  const sentNotice = await page.getByTestId('admin-team-notice').innerText()
  check('AC-01/AC-05 aviso de convite registrado (modo local)', sentNotice.includes(emails.main) && sentNotice.includes('registrado sem envio'), sentNotice)
  check('AC-01 formulário limpo depois do envio', await emailField.inputValue() === '')
  const pendingList = page.getByRole('list', { name: 'Convites pendentes' })
  await pendingList.getByText(emails.main, { exact: true }).waitFor({ timeout: 15000 })
  check('AC-01 convite aparece entre os pendentes', true)
  const [firstLink] = await linksOf(adminToken, emails.main)
  check('AC-05 link obtido do registro local do e-mail', /\/convite\/[0-9a-f]{64}$/.test(firstLink ?? ''), firstLink)
  await tallShot(page, 'equipe-1440')

  // 072: busca por nome ou e-mail e filtro entre admins e convites.
  await page.getByTestId('admin-team-search').fill(emails.main.toUpperCase())
  check('072 busca por e-mail deixa o convite e esconde o admin', await pendingList.getByText(emails.main, { exact: true }).isVisible()
    && await page.getByTestId('admin-team-admins-empty').getByText('Nenhum admin com esta busca').isVisible())
  await page.getByTestId('admin-team-search').fill('')
  await page.getByTestId('admin-team-show-admins').click()
  check('072 "Admins ativos" esconde os convites', await pendingList.count() === 0 && await page.getByRole('list', { name: 'Admins ativos' }).getByText(fixtures.admin.email, { exact: true }).isVisible())
  await page.getByTestId('admin-team-show-invites').click()
  check('072 "Convites pendentes" esconde os admins', await page.getByRole('list', { name: 'Admins ativos' }).count() === 0 && await pendingList.isVisible())
  await shot(page, 'equipe-filtro-convites-1440')
  await page.getByTestId('admin-team-clear').click()
  check('072 "Limpar filtros" mostra as duas listas', await pendingList.isVisible() && await page.getByRole('list', { name: 'Admins ativos' }).isVisible())

  // Convite pendente repetido: aviso no campo.
  await inviteByForm(page, 'Outra Pessoa', emails.main)
  await page.getByText('Já existe um convite pendente para este e-mail. Use "Reenviar" na lista.', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-01 convite pendente repetido: aviso no campo', true)
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('')
  await emailField.fill('')

  // AC-04: reenviar invalida o link anterior.
  const team = (await api('/admin/invites', { token: adminToken })).body.data
  const mainInvite = team.invites.find(invite => invite.email === emails.main)
  await page.getByTestId(`admin-invite-resend-${mainInvite.id}`).click()
  await page.getByTestId('admin-team-notice').filter({ hasText: 'O link anterior não vale mais.' }).waitFor({ timeout: 15000 })
  check('AC-04 reenviar: aviso de que o link anterior não vale mais', true)
  const links = await linksOf(adminToken, emails.main)
  const secondLink = links[0]
  check('AC-04 reenviar gera link novo', links.length === 2 && secondLink !== firstLink, JSON.stringify(links))
  const oldLookup = await api('/invites/lookup', { method: 'POST', body: { token: tokenOfLink(firstLink) } })
  check('AC-04 link anterior não vale mais (API)', oldLookup.status === 410, String(oldLookup.status))

  // AC-04: cancelar um convite pendente, com confirmação.
  await inviteByForm(page, 'Convite Cancelado', emails.cancelled)
  await pendingList.getByText(emails.cancelled, { exact: true }).waitFor({ timeout: 15000 })
  const [cancelledLink] = await linksOf(adminToken, emails.cancelled)
  const cancelledInvite = (await api('/admin/invites', { token: adminToken })).body.data.invites.find(invite => invite.email === emails.cancelled)
  const dismissed = await confirmDialog(page, () => page.getByTestId(`admin-invite-cancel-${cancelledInvite.id}`).click(), false)
  check('AC-04 cancelar pede confirmação', dismissed.includes(emails.cancelled), dismissed)
  check('AC-04 desistir da confirmação mantém o convite', await pendingList.getByText(emails.cancelled, { exact: true }).isVisible())
  await confirmDialog(page, () => page.getByTestId(`admin-invite-cancel-${cancelledInvite.id}`).click(), true)
  await page.getByTestId('admin-team-notice').filter({ hasText: 'cancelado' }).waitFor({ timeout: 15000 })
  await pendingList.getByText(emails.cancelled, { exact: true }).waitFor({ state: 'detached', timeout: 15000 })
  check('AC-04 convite cancelado sai da lista', true)
  await tallShot(page, 'equipe-reenviado-cancelado-1440')

  // AC-03: link cancelado e link substituído mostram que o convite não vale mais (fora da sessão, celular).
  {
    const guest = await openPage(browser, { viewport: 'mobile' })
    await guest.goto(appLink(cancelledLink), { waitUntil: 'domcontentloaded' })
    await guest.getByTestId('accept-invite-gone').waitFor({ timeout: 90000 })
    check('AC-03 link cancelado: convite não vale mais', (await guest.getByTestId('accept-invite-gone').innerText()).includes(INVITE_NOT_VALID))
    await shot(guest, 'convite-invalido-390')
    await guest.goto(appLink(firstLink), { waitUntil: 'domcontentloaded' })
    await guest.getByTestId('accept-invite-gone').waitFor({ timeout: 60000 })
    check('AC-03 link substituído pelo reenvio: convite não vale mais', true)
    check('AC-ui link inválido: botão para o login', await guest.getByRole('button', { name: 'Ir para o login' }).isVisible())
    await guest.context().close()
  }

  // AC-ui carregando e erro de rede da tela do link.
  {
    const guest = await openPage(browser, { viewport: 'mobile' })
    await gateRoute(guest, '**/api/v1/invites/lookup', { delayMs: 2500 })
    await guest.goto(appLink(secondLink), { waitUntil: 'domcontentloaded' })
    await guest.getByTestId('accept-invite-loading').waitFor({ timeout: 90000 })
    check('AC-ui link carregando: "Conferindo o convite…"', await guest.getByText('Conferindo o convite…').isVisible())
    await shot(guest, 'convite-carregando-390')
    await guest.unroute('**/api/v1/invites/lookup')
    await gateRoute(guest, '**/api/v1/invites/lookup', { fail: true })
    await guest.reload()
    await guest.getByTestId('accept-invite-error').waitFor({ timeout: 60000 })
    check('AC-ui link com erro de rede: "Tentar novamente"', await guest.getByRole('button', { name: 'Tentar novamente' }).isVisible())
    await guest.waitForTimeout(800) // fim da entrada animada do estado de erro
    await shot(guest, 'convite-erro-390')
    await guest.unroute('**/api/v1/invites/lookup')
    await guest.getByRole('button', { name: 'Tentar novamente' }).click()
    await guest.getByTestId('accept-invite').waitFor({ timeout: 15000 })
    check('AC-ui link: tentar de novo recupera o convite', true)
    await guest.context().close()
  }

  // AC-ui 320 e 1440 da tela do link (sem aceitar).
  for (const [label, viewport, size] of [['320', 'mobile', NARROW_320], ['1440', 'desktop', null]]) {
    const guest = await openPage(browser, { viewport })
    if (size) await guest.setViewportSize(size)
    await guest.goto(appLink(secondLink), { waitUntil: 'domcontentloaded' })
    await guest.getByTestId('accept-invite').waitFor({ timeout: 90000 })
    check(`AC-ui ${label}: tela do link sem rolagem horizontal`, await overflowOf(guest) <= 0)
    const submitBox = await guest.getByTestId('accept-invite-submit').boundingBox()
    check(`AC-ui ${label}: botão de entrar com alvo ≥ 44`, submitBox && submitBox.height >= 44, JSON.stringify(submitBox))
    await shot(guest, `convite-${label}`)
    await guest.context().close()
  }

  // AC-03: abrir o link (fora da sessão), definir a senha pela regra do cadastro e entrar direto como admin.
  {
    const guest = await openPage(browser, { viewport: 'mobile' })
    await guest.goto(appLink(secondLink), { waitUntil: 'domcontentloaded' })
    await guest.getByTestId('accept-invite').waitFor({ timeout: 90000 })
    check('AC-03 o link mostra o e-mail convidado', (await guest.getByTestId('accept-invite-email').innerText()).includes(emails.main))
    check('AC-03 nome vem preenchido do convite', await guest.getByRole('textbox', { name: 'Seu nome' }).inputValue() === 'Pessoa Convidada')
    const password = guest.getByRole('textbox', { name: 'Senha' })
    await password.fill('fraca')
    await guest.getByTestId('accept-invite-submit').click()
    check('AC-mascara senha fraca: erro no campo (regra do cadastro)', await guest.getByText('A senha deve ter pelo menos 8 caracteres', { exact: true }).isVisible())
    await password.fill('Equipe2026')
    check('AC-mascara senha sem símbolo: erro no campo', await guest.getByText('A senha deve ter pelo menos um caractere especial', { exact: true }).isVisible())
    await shot(guest, 'convite-senha-invalida-390')
    await guest.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Convidada da Equipe')
    await password.fill(PASSWORD)
    await guest.getByTestId('accept-invite-submit').click()
    await guest.getByTestId('admin-home').waitFor({ timeout: 30000 })
    // A área de admin remonta uma vez quando a sessão nova entra; espera ficar visível em vez de ler um instante só.
    await guest.waitForURL(url => new URL(url).pathname === '/admin', { timeout: 15000 }).catch(() => {})
    check('AC-03 aceitar entra direto na área de admin', await guest.getByTestId('admin-home').waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false) && new URL(guest.url()).pathname === '/admin', guest.url())
    await shot(guest, 'convite-aceito-admin-390')
    await guest.context().close()
  }
  const newLogin = await api('/auth/login', { method: 'POST', body: { email: emails.main, password: PASSWORD } })
  check('AC-03 a conta nova entra como admin com a senha definida', newLogin.status === 200 && newLogin.body.user?.role === 'admin', String(newLogin.status))
  const usedLookup = await api('/invites/lookup', { method: 'POST', body: { token: tokenOfLink(secondLink) } })
  check('AC-03 link usado não vale mais (uso único)', usedLookup.status === 410, String(usedLookup.status))
  {
    const guest = await openPage(browser, { viewport: 'mobile' })
    await guest.goto(appLink(secondLink), { waitUntil: 'domcontentloaded' })
    await guest.getByTestId('accept-invite-gone').waitFor({ timeout: 90000 })
    check('AC-03 link usado: tela mostra que o convite não vale mais', true)
    await guest.context().close()
  }

  // AC-06: o rastro registra convidar, reenviar, cancelar e aceitar.
  const audit = (await api('/admin/audit-log?target_type=admin_invite&page_size=50', { token: adminToken })).body.data.items
  for (const action of ['admin.invite.create', 'admin.invite.resend', 'admin.invite.cancel', 'admin.invite.accept']) {
    check(`AC-06 rastro: ${action}`, audit.some(item => item.action === action), JSON.stringify(audit.map(item => item.action)))
  }
  check('AC-06 aceite tem a própria conta como autora', audit.some(item => item.action === 'admin.invite.accept' && item.actor_name === 'Pessoa Convidada da Equipe'))

  // AC-01: a lista da Equipe mostra o admin novo e nenhum convite pendente.
  await page.reload()
  await openTeam(page)
  await admins.getByText(emails.main, { exact: true }).waitFor({ timeout: 15000 })
  check('AC-01 admin novo entre os ativos', true)
  check('AC-01 nenhum convite pendente depois do aceite', await page.getByTestId('admin-team-invites-empty').isVisible())
  await page.context().close()

  // AC-ui 390 e 320 da seção Equipe, com um convite pendente para o cartão.
  await api('/admin/invites', { method: 'POST', token: adminToken, body: { name: 'Pessoa com um Nome Bem Comprido para Testar Quebra', email: `nome-longo-${suffix}@mygroomer-exemplo-de-dominio.test` } })
  for (const [label, size] of [['390', null], ['320', NARROW_320]]) {
    const narrow = await openPage(browser, { viewport: 'mobile' })
    if (size) await narrow.setViewportSize(size)
    await loginAdmin(narrow)
    await openTeam(narrow)
    await narrow.getByRole('list', { name: 'Convites pendentes' }).waitFor({ timeout: 15000 })
    check(`AC-ui ${label}: Equipe sem rolagem horizontal`, await overflowOf(narrow) <= 0)
    const resendButton = narrow.getByRole('button', { name: /^Reenviar convite de/ }).first()
    const box = await resendButton.boundingBox()
    check(`AC-ui ${label}: "Reenviar" com alvo ≥ 44 dentro da largura`, box && box.height >= 44 && box.x + box.width <= (size?.width ?? 390) + 1, JSON.stringify(box))
    await tallShot(narrow, `equipe-${label}`, 2200)
    await narrow.context().close()
  }
} catch (error) {
  run.fail(error)
} finally {
  // Limpeza: convites e contas criados por este spec (o rastro fica; o reset do e2e o limpa).
  try {
    await pool.query("DELETE FROM admin_invites WHERE email LIKE $1", [`%${suffix}@%`])
    const removed = await pool.query("DELETE FROM users WHERE email LIKE $1 AND role = 'admin' RETURNING id", [`%${suffix}@%`])
    check('limpeza: convites e contas do spec removidos', true, String(removed.rowCount))
  } catch (error) {
    run.fail(error)
  }
  await pool.end().catch(() => {})
  await run.finish(browser)
}
