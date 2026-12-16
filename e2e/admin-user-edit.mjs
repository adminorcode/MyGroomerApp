import { apiUrl, evidenceFile, launchBrowser, loginAdmin, fixtures, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Ticket 075 — edição da conta pelo admin: nome, e-mail, telefone (máscara), endereço e papel.
// AC-01 editar e salvar com motivo · AC-02 validação na tela (e-mail, telefone, motivo, tutor sem
// telefone) · AC-03 e-mail repetido recusado pela API · AC-04 troca de papel com confirmação e
// sessão antiga cortada · AC-05 histórico · AC-ui larguras 1440/390/320.
// Usa uma conta descartável criada no início; as contas do seed não são alteradas.
const plan = '075-admin-user-edit'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-user-edit.mjs',
  evidence: evidenceFile(plan, 'admin-user-edit.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
const REASON = 'Pedido do próprio usuário pelo suporte.'
const PASSWORD = 'Senha#e2e1'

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
const overflowOf = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function openUser(page, email) {
  const nav = page.getByTestId('admin-section-users-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
  const field = page.getByRole('textbox', { name: 'Buscar por nome ou e-mail' })
  await field.fill(email)
  await page.getByTestId('admin-users-count').filter({ hasText: `"${email}"` }).waitFor({ timeout: 15000 })
  await page.getByText(email, { exact: true }).first().click()
  await page.getByTestId('admin-user-detail').waitFor({ timeout: 15000 })
}

async function tallShot(page, name, height = 2400) {
  const size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height })
  await page.waitForTimeout(300)
  await shot(page, name)
  await page.setViewportSize(size)
}

async function narrowChecks(browser, size, label, email) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await page.setViewportSize(size)
  await loginAdmin(page)
  await openUser(page, email)
  await page.getByTestId('admin-user-edit').click()
  await page.getByTestId('admin-user-edit-panel').waitFor()
  check(`AC-ui ${label}: painel de edição sem rolagem horizontal`, await overflowOf(page) <= 0)
  const save = await page.getByTestId('admin-user-edit-save').boundingBox()
  check(`AC-ui ${label}: "Salvar alterações" com alvo ≥ 44 e dentro da tela`, save && save.height >= 44 && save.x + save.width <= size.width + 1, JSON.stringify(save))
  // A conta já virou profissional no fluxo principal: o outro papel é Tutor.
  await page.getByTestId('admin-user-edit-role-customer').click()
  check(`AC-ui ${label}: aviso da troca de papel visível`, await page.getByTestId('admin-user-edit-role-warning').isVisible())
  await tallShot(page, `${label}-edicao`, 2000)
  await page.getByTestId('admin-user-edit-cancel').click()
  check(`AC-ui ${label}: cancelar volta aos dados`, await page.getByTestId('admin-user-contact').isVisible())
  await page.context().close()
}

const browser = await launchBrowser()
const tag = Date.now().toString(36)
const original = { name: 'Tutora Edição', email: `edicao-${tag}@e2e.test`, phone: '+5511987650001' }
const edited = { name: 'Tutora Editada Souza', email: `editada-${tag}@e2e.test` }
let adminToken
try {
  adminToken = await tokenOf(fixtures.admin)
  const created = await api('/auth/register', {
    method: 'POST',
    body: { name: original.name, email: original.email, password: PASSWORD, role: 'customer', phone_number: original.phone, accepted_terms: true },
  })
  check('setup: conta descartável criada', created.status === 201 || created.status === 200, JSON.stringify(created.body))
  const tutorToken = await tokenOf({ email: original.email, password: PASSWORD })
  check('setup: conta descartável entra', Boolean(tutorToken))

  const page = await openPage(browser, { viewport: 'desktop' })
  await loginAdmin(page)
  await openUser(page, original.email)
  check('AC-01 botão "Editar" nos dados da conta', await page.getByTestId('admin-user-edit').isVisible())
  await page.getByTestId('admin-user-edit').click()
  const panel = page.getByTestId('admin-user-edit-panel')
  await panel.waitFor()
  check('AC-01 formulário vem preenchido', await page.getByRole('textbox', { name: /Nome/ }).inputValue() === original.name
    && await page.getByRole('textbox', { name: /E-mail/ }).inputValue() === original.email)
  check('AC-02 telefone salvo aparece com máscara', await page.getByRole('textbox', { name: /Telefone/ }).inputValue() === '(11) 98765-0001')
  await tallShot(page, 'desktop-edicao-aberta')

  // AC-02 validação na tela: nada vai para a API com dados inválidos.
  let patches = 0
  page.on('request', request => { if (request.method() === 'PATCH' && request.url().includes('/admin/users/')) patches++ })
  await page.getByRole('textbox', { name: /Nome/ }).fill('   ')
  await page.getByRole('textbox', { name: /E-mail/ }).fill('sem-arroba')
  const phone = page.getByRole('textbox', { name: /Telefone/ })
  await phone.fill('')
  await phone.pressSequentially('1198')
  await page.getByTestId('admin-user-edit-save').click()
  check('AC-02 nome vazio: erro no campo', await panel.getByText('Informe o nome.', { exact: true }).isVisible())
  check('AC-02 e-mail inválido: erro no campo', await panel.getByText('Informe um e-mail válido.', { exact: true }).isVisible())
  check('AC-02 telefone incompleto: erro no campo', await panel.getByText('Informe um telefone brasileiro válido com DDD.', { exact: true }).isVisible())
  check('AC-02 motivo vazio: erro no campo', await panel.getByText('Informe o motivo.', { exact: true }).isVisible())
  const errorColor = await panel.getByText('Informe o nome.', { exact: true }).evaluate(node => getComputedStyle(node).color)
  check('AC-ui erro do campo em feedback.error', errorColor === color.feedback.error, errorColor)
  check('AC-02 com erro, nenhum PATCH enviado', patches === 0, String(patches))
  await phone.fill('')
  await page.getByTestId('admin-user-edit-save').click()
  check('AC-02 tutor sem telefone: erro no campo', await panel.getByText('Tutor precisa de um telefone de contato.', { exact: true }).isVisible())
  await tallShot(page, 'desktop-edicao-erros')

  // AC-02 máscara na digitação.
  await phone.pressSequentially('21912345678')
  check('AC-02 máscara do telefone na digitação', await phone.inputValue() === '(21) 91234-5678', await phone.inputValue())

  // AC-03 e-mail de outra conta: recusado pela API e mostrado no painel.
  await page.getByRole('textbox', { name: /Nome/ }).fill(edited.name)
  await page.getByRole('textbox', { name: /E-mail/ }).fill(fixtures.tutor.email)
  await page.getByRole('textbox', { name: /Motivo/ }).fill(REASON)
  await page.getByTestId('admin-user-edit-save').click()
  await page.getByTestId('admin-user-edit-error').waitFor({ timeout: 10000 })
  check('AC-03 e-mail repetido: "já está em uso"', /já está em uso/.test(await page.getByTestId('admin-user-edit-error').innerText()))

  // AC-01 salvar.
  await page.getByRole('textbox', { name: /E-mail/ }).fill(edited.email)
  await page.getByRole('textbox', { name: /Endereço/ }).fill('Rua das Flores, 120 - São Paulo')
  await page.getByTestId('admin-user-edit-save').click()
  await page.getByTestId('admin-user-action-done').waitFor({ timeout: 10000 })
  const done = await page.getByTestId('admin-user-action-done').innerText()
  check('AC-01 aviso lista os campos alterados', /Dados atualizados: nome, e-mail, telefone e endereço/.test(done), done)
  check('AC-01 cabeçalho com o nome novo', await page.getByRole('heading', { name: edited.name }).isVisible())
  check('AC-01 e-mail novo nos dados', await page.getByTestId('admin-user-email').getByText(edited.email).isVisible())
  check('AC-01 telefone novo formatado', /\(21\) 91234-5678/.test(await page.getByTestId('admin-user-phone').innerText()))
  await page.getByTestId('admin-user-history-0').getByText(/^Alterou:/).waitFor({ timeout: 10000 })
  const history = await page.getByTestId('admin-user-history-0').textContent()
  check('AC-05 histórico: alteração com campos e motivo', /Dados da conta alterados/.test(history) && /Alterou: nome, e-mail, telefone e endereço/.test(history) && history.includes(REASON), history)
  check('AC-01 login pelo e-mail novo', Boolean(await tokenOf({ email: edited.email, password: PASSWORD })))
  check('AC-01 login pelo e-mail antigo recusado', !(await tokenOf({ email: original.email, password: PASSWORD })))
  await tallShot(page, 'desktop-edicao-salva')

  // AC-04 troca de papel: confirmação; cancelar não muda; confirmar muda e corta a sessão antiga.
  await page.getByTestId('admin-user-edit').click()
  await page.getByTestId('admin-user-edit-role-provider').click()
  check('AC-04 aviso da troca de papel', await page.getByTestId('admin-user-edit-role-warning').isVisible())
  await page.getByRole('textbox', { name: /Motivo/ }).fill(REASON)
  const answer = accept => new Promise(resolve => page.once('dialog', async dialog => {
    const text = dialog.message()
    if (accept) await dialog.accept()
    else await dialog.dismiss()
    resolve(text)
  }))
  let asked = answer(false)
  await page.getByTestId('admin-user-edit-save').click()
  const message = await asked
  check('AC-04 confirmação nomeia os papéis', /de Tutor para Profissional/.test(message), message)
  const userId = (await api(`/admin/users?q=${encodeURIComponent(edited.email)}`, { token: adminToken })).body.data.items[0]?.id
  check('AC-04 cancelar a confirmação não troca o papel', (await api(`/admin/users/${userId}`, { token: adminToken })).body.data.role === 'customer')
  asked = answer(true)
  await page.getByTestId('admin-user-edit-save').click()
  await asked
  await page.getByTestId('admin-user-action-done').waitFor({ timeout: 10000 })
  check('AC-04 papel trocado para Profissional', /Dados atualizados: papel/.test(await page.getByTestId('admin-user-action-done').innerText()))
  const detail = (await api(`/admin/users/${userId}`, { token: adminToken })).body.data
  check('AC-04 profissional novo sem selo de verificado', detail.role === 'provider' && detail.provider?.is_verified === false, JSON.stringify(detail.provider))
  const staleSearch = await api('/pets', { token: tutorToken })
  check('AC-04 sessão antiga cortada (401 session_outdated)', staleSearch.status === 401 && staleSearch.body.code === 'session_outdated', JSON.stringify(staleSearch))
  await tallShot(page, 'desktop-papel-trocado')
  await page.context().close()

  await narrowChecks(browser, { width: 390, height: 844 }, '390', edited.email)
  await narrowChecks(browser, { width: 320, height: 700 }, '320', edited.email)
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
