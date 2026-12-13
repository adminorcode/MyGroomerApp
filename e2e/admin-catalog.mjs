import { apiUrl, evidenceFile, fixtures, gateRoute, launchBrowser, loginAdmin, openPage, saveScreenshot, startRun } from './harness.mjs'
import { color } from './tokens.mjs'

// Épico 060, ticket 063 — Catálogo: tipos de profissional, categorias e serviços.
// AC-01 três listas com ativos, inativos e situação · AC-02 criar e renomear com nome obrigatório e erro da API no campo
// AC-03 ativar e desativar pela lista; desativar confirma e explica · AC-04 excluir só sem uso; em uso mostra o motivo e oferece desativar
// AC-ui carregando, vazio, erro, 1440/390/320. O spec restaura o catálogo do seed ao final.
const plan = '060-admin-area/063-catalog-admin-screens'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/admin-catalog.mjs',
  evidence: evidenceFile(plan, 'admin-catalog.log'),
})
const { check } = run
// Espera as animações de entrada e saída (folha, modal, MGEnter) antes da captura.
const SETTLE_MS = 600
const shot = async (page, name) => {
  await page.waitForTimeout(SETTLE_MS)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
}
const NARROW_320 = { width: 320, height: 700 }

// Seed local (`API/src/scripts/seed-local.ts`): nomes e situação originais.
const SEED = {
  types: [{ name: 'Groomer' }],
  categories: [{ name: 'Banho e Tosa' }],
  services: [{ name: 'Banho' }, { name: 'Tosa' }, { name: 'Banho e tosa' }],
}
const PATHS = { types: '/professional-types', categories: '/categories', services: '/services' }
const CREATED_SUFFIX = 'E2E'

const apiBase = `${apiUrl}/api/v1`
async function adminToken() {
  const response = await fetch(`${apiBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fixtures.admin),
  })
  if (!response.ok) throw new Error('login admin')
  return (await response.json()).token
}
async function api(token, route, method = 'GET', body) {
  const response = await fetch(apiBase + route, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
const listAll = async (token, kind) => (await api(token, `${PATHS[kind]}?include_inactive=true${kind === 'services' ? '&limit=500' : ''}`)).body?.data ?? []

/** URL da lista de um tipo de item (GET com include_inactive), para simular carregando, erro e vazio. */
// Mesma referência no `route` e no `unroute`.
const LIST_ROUTES = Object.fromEntries(Object.entries(PATHS).map(([kind, path]) => [kind, url => url.pathname.endsWith(`/api/v1${path}`) && url.searchParams.get('include_inactive') === 'true']))
const listRoute = kind => LIST_ROUTES[kind]
const createCategoryRoute = url => url.pathname.endsWith('/api/v1/categories') && !url.search

const focusedLabel = page => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
// 072: no computador a lista é uma tabela (role row); no celular, cartões (role listitem).
const row = (page, name, status) => page.getByRole('row', { name: `${name}, ${status}`, exact: true }).or(page.getByRole('listitem', { name: `${name}, ${status}`, exact: true }))
const anyRow = (page, name) => page.getByRole('row', { name: new RegExp(`^${name}, `) }).or(page.getByRole('listitem', { name: new RegExp(`^${name}, `) }))
/** 072: o catálogo mostra uma lista por vez, em abas. */
async function showTab(page, kind) {
  const tab = page.getByTestId(`admin-catalog-tab-${kind}`)
  if (await tab.getAttribute('aria-selected') !== 'true') await tab.click()
  await page.getByTestId(`catalog-${kind}`).waitFor({ timeout: 10000 })
}
const dialog = page => page.getByTestId('catalog-dialog')
const sheet = page => page.getByTestId('catalog-sheet')
const nameField = page => sheet(page).getByRole('textbox', { name: 'Nome' })

async function openCatalog(page) {
  const nav = page.getByTestId('admin-section-catalog-nav').filter({ visible: true }).first()
  await nav.scrollIntoViewIfNeeded()
  await nav.click()
  await page.getByTestId('admin-catalog').waitFor({ timeout: 20000 })
}

async function waitLists(page) {
  for (const kind of ['services', 'categories', 'types']) {
    await showTab(page, kind)
    await page.getByTestId(`catalog-${kind}`).locator('[role="table"], [role="list"]').first().waitFor({ timeout: 20000 })
  }
}

async function noOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(`AC-ui ${label}: sem rolagem horizontal da página`, overflow <= 0, `excesso ${overflow}`)
}

/** Cria pelo app (AC-02): vazio recusa, nome repetido mostra o erro da API no campo, nome novo cria. */
async function createFlow(page, { kind, newLabel, required, duplicate, duplicateError, name, category, done }) {
  await showTab(page, kind)
  await page.getByTestId(`catalog-${kind}-new`).click()
  await sheet(page).waitFor()
  await page.getByTestId('catalog-save').click()
  await sheet(page).getByText(required, { exact: true }).waitFor({ timeout: 5000 }).catch(() => {})
  check(`AC-02 ${kind}: nome vazio não salva e mostra "${required}" no campo`,
    await sheet(page).getByText(required, { exact: true }).isVisible() && await nameField(page).getAttribute('aria-invalid') === 'true')
  if (kind === 'types') await shot(page, 'catalogo-nome-obrigatorio-1440')
  if (category) await sheet(page).getByRole('radio', { name: category, exact: true }).click()
  await nameField(page).fill(duplicate)
  await page.getByTestId('catalog-save').click()
  const dupVisible = await sheet(page).getByText(duplicateError, { exact: true }).waitFor({ timeout: 10000 }).then(() => true, () => false)
  check(`AC-02 ${kind}: nome repetido sem diferenciar maiúsculas ("${duplicate}") mostra no campo o erro da API`,
    dupVisible && await nameField(page).getAttribute('aria-invalid') === 'true', duplicateError)
  if (kind === 'types') await shot(page, 'catalogo-nome-repetido-1440')
  await nameField(page).fill(name)
  await page.getByTestId('catalog-save').click()
  await sheet(page).waitFor({ state: 'hidden', timeout: 10000 })
  const created = await row(page, name, kind === 'categories' ? 'ativa' : 'ativo').waitFor({ timeout: 10000 }).then(() => true, () => false)
  check(`AC-02 ${kind}: "${newLabel}" cria "${name}" ativo na lista`, created)
  check(`AC-02 ${kind}: aviso "${done}"`, await page.getByTestId(`catalog-${kind}-notice`).getByText(done, { exact: true }).isVisible())
}

async function renameFlow(page, { kind, from, to, status }) {
  await showTab(page, kind)
  await page.getByRole('button', { name: `Editar ${from}`, exact: true }).click()
  await sheet(page).waitFor()
  check(`AC-02 ${kind}: renomear abre com o nome atual`, await nameField(page).inputValue() === from)
  await nameField(page).fill('   ')
  await page.getByTestId('catalog-save').click()
  check(`AC-02 ${kind}: renomear com nome em branco não salva`, await nameField(page).getAttribute('aria-invalid') === 'true' && await sheet(page).isVisible())
  await nameField(page).fill(to)
  await page.getByTestId('catalog-save').click()
  await sheet(page).waitFor({ state: 'hidden', timeout: 10000 })
  check(`AC-02 ${kind}: renomeado para "${to}"`, await row(page, to, status).waitFor({ timeout: 10000 }).then(() => true, () => false) && await row(page, from, status).count() === 0)
}

async function toggleFlow(page, { kind, name, active, inactive, explain }) {
  await showTab(page, kind)
  // Cancelar mantém ativo.
  await page.getByRole('button', { name: `Desativar ${name}`, exact: true }).click()
  await dialog(page).waitFor()
  const text = await dialog(page).innerText()
  check(`AC-03 ${kind}: desativar pede confirmação e explica que some para tutores e profissionais`, text.includes(explain), text)
  if (kind === 'types') await shot(page, 'catalogo-confirmar-desativar-1440')
  await dialog(page).getByRole('button', { name: 'Cancelar', exact: true }).click()
  await dialog(page).waitFor({ state: 'hidden' })
  check(`AC-03 ${kind}: cancelar mantém "${name}" ativo`, await row(page, name, active).isVisible())
  await page.getByRole('button', { name: `Desativar ${name}`, exact: true }).click()
  await dialog(page).getByTestId('catalog-dialog-confirm').click()
  await dialog(page).waitFor({ state: 'hidden', timeout: 10000 })
  check(`AC-03 ${kind}: confirmado, "${name}" fica inativo na lista`, await row(page, name, inactive).waitFor({ timeout: 10000 }).then(() => true, () => false))
  check(`AC-ui ${kind}: depois de confirmar, o foco volta ao botão da linha ("Ativar ${name}")`, await focusedLabel(page) === `Ativar ${name}`, await focusedLabel(page))
  // Ativar não pede confirmação.
  await page.getByRole('button', { name: `Ativar ${name}`, exact: true }).click()
  check(`AC-03 ${kind}: ativar pela lista, sem confirmação`, await row(page, name, active).waitFor({ timeout: 10000 }).then(() => true, () => false) && await dialog(page).count() === 0)
  check(`AC-ui ${kind}: depois de ativar, o foco continua no botão da linha ("Desativar ${name}")`, await focusedLabel(page) === `Desativar ${name}`, await focusedLabel(page))
}

async function deleteUnused(page, { kind, name, status, done }) {
  await showTab(page, kind)
  await page.getByRole('button', { name: `Excluir ${name}`, exact: true }).click()
  await dialog(page).waitFor()
  check(`AC-04 ${kind}: excluir pede confirmação`, (await dialog(page).innerText()).includes('não pode ser desfeita'))
  await dialog(page).getByTestId('catalog-dialog-confirm').click()
  await dialog(page).waitFor({ state: 'hidden', timeout: 10000 })
  check(`AC-04 ${kind}: "${name}" sem uso é excluído`, await row(page, name, status).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false))
  check(`AC-04 ${kind}: aviso "${done}"`, await page.getByTestId(`catalog-${kind}-notice`).getByText(done, { exact: true }).isVisible())
}

async function deleteInUse(page, { kind, name, reason, deactivate }) {
  await showTab(page, kind)
  await page.getByRole('button', { name: `Excluir ${name}`, exact: true }).click()
  await dialog(page).waitFor()
  await dialog(page).getByTestId('catalog-dialog-confirm').click()
  const shown = await dialog(page).getByTestId('catalog-dialog-reason').getByText(reason, { exact: true }).waitFor({ timeout: 10000 }).then(() => true, () => false)
  check(`AC-04 ${kind}: "${name}" em uso não é excluído e mostra o motivo da API`, shown, reason)
  const offer = dialog(page).getByRole('button', { name: 'Desativar', exact: true })
  check(`AC-04 ${kind}: em uso, oferece desativar`, await offer.isVisible())
  if (kind === 'types') await shot(page, 'catalogo-em-uso-1440')
  if (deactivate) {
    await offer.click()
    await dialog(page).waitFor({ state: 'hidden', timeout: 10000 })
    check(`AC-04 ${kind}: "Desativar" da oferta deixa "${name}" inativo`, await row(page, name, deactivate.inactive).waitFor({ timeout: 10000 }).then(() => true, () => false))
    await page.getByRole('button', { name: `Ativar ${name}`, exact: true }).click()
    await row(page, name, deactivate.active).waitFor({ timeout: 10000 })
  } else {
    await dialog(page).getByRole('button', { name: 'Cancelar', exact: true }).click()
    await dialog(page).waitFor({ state: 'hidden' })
  }
  check(`AC-04 ${kind}: "${name}" continua na lista`, await anyRow(page, name).count() === 1)
}

async function restoreSeed() {
  const token = await adminToken()
  // Primeiro serviços (dependem de categoria), depois categorias e tipos.
  for (const kind of ['services', 'categories', 'types']) {
    for (const item of await listAll(token, kind)) {
      if (item.name.endsWith(CREATED_SUFFIX)) await api(token, `${PATHS[kind]}/${item.id}`, 'DELETE')
    }
  }
  for (const kind of ['categories', 'types', 'services']) {
    for (const item of await listAll(token, kind)) {
      if (!item.is_active) await api(token, `${PATHS[kind]}/${item.id}`, 'PATCH', { is_active: true })
    }
  }
  const state = {}
  for (const kind of ['types', 'categories', 'services']) {
    state[kind] = (await listAll(token, kind)).map(item => ({ name: item.name, active: item.is_active }))
  }
  return state
}

async function narrow(browser, size, label) {
  const page = await openPage(browser, { viewport: 'mobile' })
  if (size) await page.setViewportSize(size)
  const width = size?.width ?? 390
  await loginAdmin(page)
  await openCatalog(page)
  await waitLists(page)
  await noOverflow(page, label)
  const tabsBox = await page.getByRole('tablist', { name: 'Listas do catálogo' }).boundingBox()
  check(`AC-ui ${label}: abas numa linha só (rolam na horizontal se faltar espaço)`, tabsBox && tabsBox.height <= 52, JSON.stringify(tabsBox))
  // Ações da linha inteiras dentro da tela, alvo ≥ 44.
  for (const name of ['Desativar Groomer', 'Excluir Groomer', 'Editar Groomer']) {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox()
    check(`AC-ui ${label}: "${name}" visível e tocável`, box && box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 44, JSON.stringify(box))
  }
  await showTab(page, 'categories')
  const newBox = await page.getByTestId('catalog-categories-new').boundingBox()
  check(`AC-ui ${label}: "Nova categoria" inteiro na tela`, newBox && newBox.x + newBox.width <= width + 1, JSON.stringify(newBox))
  await shot(page, `catalogo-${label}`)
  await showTab(page, 'services')
  await shot(page, `catalogo-servicos-${label}`)
  // Folha de serviço com categoria e erro no campo.
  await page.getByTestId('catalog-services-new').click()
  await sheet(page).waitFor()
  await page.getByTestId('catalog-save').click()
  const sheetBox = await sheet(page).boundingBox()
  check(`AC-ui ${label}: folha de novo serviço cabe na largura`, sheetBox && sheetBox.x >= 0 && sheetBox.x + sheetBox.width <= width + 1, JSON.stringify(sheetBox))
  check(`AC-ui ${label}: erros de nome e categoria aparecem nos campos`, await sheet(page).getByText('Informe o nome do serviço', { exact: true }).isVisible() && await sheet(page).getByText('Escolha a categoria do serviço', { exact: true }).isVisible())
  await shot(page, `catalogo-novo-servico-${label}`)
  await sheet(page).getByRole('button', { name: 'Fechar', exact: true }).click()
  await sheet(page).waitFor({ state: 'hidden' })
  // Confirmação cabe na tela.
  await showTab(page, 'categories')
  await page.getByRole('button', { name: 'Desativar Banho e Tosa', exact: true }).click()
  await dialog(page).waitFor()
  const dialogBox = await dialog(page).boundingBox()
  check(`AC-ui ${label}: confirmação de desativar cabe na tela`, dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= width + 1, JSON.stringify(dialogBox))
  await shot(page, `catalogo-confirmar-desativar-${label}`)
  await dialog(page).getByRole('button', { name: 'Cancelar', exact: true }).click()
  await page.context().close()
}

const browser = await launchBrowser()
try {
  // --- 1440: carregando, três listas e fluxos completos.
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    check('AC-01 Catálogo no menu lateral do admin', await page.getByTestId('admin-section-catalog-nav').filter({ visible: true }).first().waitFor({ timeout: 10000 }).then(() => true, () => false))
    await gateRoute(page, listRoute('types'), { delayMs: 2500 })
    await openCatalog(page)
    check('AC-ui carregando: a lista de tipos mostra indicador com texto', await page.getByTestId('catalog-types-loading').isVisible()
      && await page.getByRole('progressbar', { name: 'Carregando tipos de profissional…' }).isVisible())
    await shot(page, 'catalogo-carregando-1440')
    await waitLists(page)
    await page.unroute(listRoute('types'))
    const desktopTabs = await page.getByRole('tablist', { name: 'Listas do catálogo' }).boundingBox()
    check('072 abas numa linha só no computador (altura de uma aba)', desktopTabs && desktopTabs.height <= 52, JSON.stringify(desktopTabs))
    check('AC-01 URL /admin/catalogo', new URL(page.url()).pathname === '/admin/catalogo', page.url())

    // AC-01: três listas com os itens do seed e a situação de cada um.
    for (const [kind, title] of [['types', 'Tipos de profissional'], ['categories', 'Categorias'], ['services', 'Serviços']]) {
      await showTab(page, kind)
      check(`AC-01 aba "${title}" selecionada, com a quantidade`, await page.getByTestId(`admin-catalog-tab-${kind}`).getAttribute('aria-selected') === 'true'
        && await page.getByRole('tab', { name: `${title}, ${SEED[kind].length}`, exact: true }).isVisible())
      check(`AC-01 lista "${title}" com cabeçalho`, await page.getByTestId(`catalog-${kind}`).getByRole('heading', { name: title, exact: true }).isVisible())
      for (const { name } of SEED[kind]) {
        check(`AC-01 ${kind}: "${name}" com a situação`, await row(page, name, kind === 'categories' ? 'ativa' : 'ativo').isVisible())
      }
    }
    check('AC-01 serviços mostram a categoria', await row(page, 'Banho', 'ativo').getByText('Banho e Tosa', { exact: true }).isVisible())
    check('072 tabela no computador com Nome, Categoria, Situação e Ações',
      JSON.stringify(await page.getByTestId('catalog-services-table').getByRole('columnheader').allInnerTexts()) === JSON.stringify(['NOME', 'CATEGORIA', 'SITUAÇÃO', 'AÇÕES']),
      JSON.stringify(await page.getByTestId('catalog-services-table').getByRole('columnheader').allInnerTexts()))
    await shot(page, 'catalogo-servicos-1440')

    // 072: busca e filtros de situação e categoria.
    await page.getByTestId('admin-catalog-category-__none__').click()
    check('072 filtro "Sem categoria" sem resultados mostra o vazio com "Limpar filtros"', await page.getByTestId('catalog-services-no-results').waitFor({ timeout: 5000 }).then(() => true, () => false))
    await page.getByTestId('catalog-services-no-results').getByRole('button', { name: 'Limpar filtros' }).click()
    check('072 "Limpar filtros" traz a lista de volta', await row(page, 'Tosa', 'ativo').isVisible())
    await page.getByTestId('admin-catalog-search').fill('tosa')
    await page.getByTestId('admin-catalog-status-inactive').click()
    check('072 busca + situação "Inativos": nenhum serviço inativo', await page.getByTestId('catalog-services-no-results').isVisible())
    await page.getByTestId('admin-catalog-status-active').click()
    const shown = await page.getByTestId('catalog-services-table').getByRole('row').count() - 1
    check('072 busca "tosa" encontra pelo nome e pela categoria', shown === 3, `linhas ${shown}`)
    check('072 contagem mostra o recorte', (await page.getByTestId('catalog-services-count').innerText()).startsWith('3 de 3'), await page.getByTestId('catalog-services-count').innerText())
    await page.getByTestId('admin-catalog-search').fill('xyz')
    check('072 busca sem resultado', await page.getByTestId('catalog-services-no-results').isVisible())
    await shot(page, 'catalogo-busca-sem-resultado-1440')
    await page.getByTestId('admin-catalog-clear').click()
    check('072 "Limpar filtros" da barra limpa busca e situação', await page.getByTestId('admin-catalog-search').inputValue() === '' && await row(page, 'Banho', 'ativo').isVisible())
    await showTab(page, 'types')
    const badgeColor = await row(page, 'Groomer', 'ativo').getByText('Ativo', { exact: true }).evaluate(el => getComputedStyle(el).color)
    check('AC-ui situação "Ativo" em feedback.success (texto, não só cor)', badgeColor === color.feedback.success, badgeColor)
    await shot(page, 'catalogo-1440')

    // AC-02: criar e renomear nas três listas.
    await createFlow(page, { kind: 'types', newLabel: 'Novo tipo', required: 'Informe o nome do tipo', duplicate: 'groomer', duplicateError: 'Já existe um tipo com esse nome', name: 'Adestrador E2E', done: 'Tipo criado.' })
    await renameFlow(page, { kind: 'types', from: 'Adestrador E2E', to: 'Passeador E2E', status: 'ativo' })
    await createFlow(page, { kind: 'categories', newLabel: 'Nova categoria', required: 'Informe o nome da categoria', duplicate: 'banho e tosa', duplicateError: 'Já existe uma categoria com esse nome', name: 'Estética E2E', done: 'Categoria criada.' })
    await renameFlow(page, { kind: 'categories', from: 'Estética E2E', to: 'Estética Pet E2E', status: 'ativa' })
    await createFlow(page, { kind: 'services', newLabel: 'Novo serviço', required: 'Informe o nome do serviço', duplicate: 'BANHO', duplicateError: 'Já existe um serviço com esse nome', name: 'Hidratação E2E', category: 'Estética Pet E2E', done: 'Serviço criado.' })
    check('AC-02 services: serviço criado na categoria escolhida', await row(page, 'Hidratação E2E', 'ativo').getByText('Estética Pet E2E', { exact: true }).isVisible())
    await renameFlow(page, { kind: 'services', from: 'Hidratação E2E', to: 'Hidratação Pet E2E', status: 'ativo' })

    // Erro de rede ao salvar: a folha continua aberta com o aviso.
    await gateRoute(page, createCategoryRoute, { fail: true })
    await showTab(page, 'categories')
    await page.getByTestId('catalog-categories-new').click()
    await nameField(page).fill('Falha E2E')
    await page.getByTestId('catalog-save').click()
    check('AC-ui erro ao salvar: a folha mostra o aviso e continua aberta', await page.getByTestId('catalog-sheet-error').waitFor({ timeout: 10000 }).then(() => true, () => false))
    await shot(page, 'catalogo-erro-salvar-1440')
    await page.unroute(createCategoryRoute)
    await sheet(page).getByRole('button', { name: 'Fechar', exact: true }).click()
    await sheet(page).waitFor({ state: 'hidden' })

    // AC-03: desativar (com confirmação) e ativar nas três listas.
    await toggleFlow(page, { kind: 'types', name: 'Passeador E2E', active: 'ativo', inactive: 'inativo', explain: 'O tipo some para tutores e profissionais' })
    await toggleFlow(page, { kind: 'categories', name: 'Estética Pet E2E', active: 'ativa', inactive: 'inativa', explain: 'A categoria some para tutores e profissionais' })
    await toggleFlow(page, { kind: 'services', name: 'Hidratação Pet E2E', active: 'ativo', inactive: 'inativo', explain: 'O serviço some para tutores e profissionais' })
    // Efeito real: inativo some da lista pública de tipos.
    await showTab(page, 'types')
    await page.getByRole('button', { name: 'Desativar Passeador E2E', exact: true }).click()
    await dialog(page).getByTestId('catalog-dialog-confirm').click()
    await row(page, 'Passeador E2E', 'inativo').waitFor({ timeout: 10000 })
    await dialog(page).waitFor({ state: 'hidden', timeout: 10000 })
    const publicTypes = await (await fetch(`${apiBase}/professional-types/public`)).json()
    check('AC-03 tipo inativo some da lista pública (cadastro de profissional)', !publicTypes.data.some(type => type.name === 'Passeador E2E'), JSON.stringify(publicTypes.data))
    await shot(page, 'catalogo-inativo-1440')

    // AC-04: em uso mostra o motivo da API e oferece desativar.
    await deleteInUse(page, { kind: 'types', name: 'Groomer', reason: 'Não é possível excluir um tipo que já tem profissional ou serviço vinculado', deactivate: { active: 'ativo', inactive: 'inativo' } })
    await deleteInUse(page, { kind: 'categories', name: 'Banho e Tosa', reason: 'Não é possível excluir uma categoria que já tem serviço' })
    await deleteInUse(page, { kind: 'services', name: 'Banho', reason: 'Não é possível excluir um serviço que já tem oferta de profissional' })
    // Sem uso: exclui (serviço antes da categoria, que deixa de ter serviço).
    await deleteUnused(page, { kind: 'services', name: 'Hidratação Pet E2E', status: 'ativo', done: 'Serviço excluído.' })
    await deleteUnused(page, { kind: 'categories', name: 'Estética Pet E2E', status: 'ativa', done: 'Categoria excluída.' })
    await deleteUnused(page, { kind: 'types', name: 'Passeador E2E', status: 'inativo', done: 'Tipo excluído.' })
    await noOverflow(page, '1440')
    await page.context().close()
  }

  // --- 1440: erro de carregamento com nova tentativa, e lista vazia.
  {
    const page = await openPage(browser, { viewport: 'desktop' })
    await loginAdmin(page)
    await gateRoute(page, listRoute('categories'), { fail: true })
    await page.route(listRoute('services'), route => route.fulfill({ json: { success: true, data: [] } }))
    await openCatalog(page)
    await showTab(page, 'categories')
    const failed = await page.getByTestId('catalog-categories-error').waitFor({ timeout: 20000 }).then(() => true, () => false)
    check('AC-ui erro: categorias mostram falha com "Tentar novamente"', failed && await page.getByTestId('catalog-categories-error').getByRole('button', { name: 'Tentar novamente' }).isVisible())
    check('AC-ui erro: "Nova categoria" desabilitado enquanto a lista falha', await page.getByTestId('catalog-categories-new').isDisabled() || await page.getByTestId('catalog-categories-new').getAttribute('aria-disabled') === 'true')
    await showTab(page, 'types')
    check('AC-ui erro numa lista não derruba as outras', await row(page, 'Groomer', 'ativo').waitFor({ timeout: 10000 }).then(() => true, () => false))
    await showTab(page, 'services')
    const empty = await page.getByTestId('catalog-services-empty').waitFor({ timeout: 10000 }).then(() => true, () => false)
    check('AC-ui vazio: serviços sem itens mostram o estado vazio com "Novo serviço"', empty && await page.getByTestId('catalog-services-empty').getByRole('button', { name: 'Novo serviço' }).isVisible())
    await shot(page, 'catalogo-erro-e-vazio-1440')
    await page.unroute(listRoute('categories'))
    await showTab(page, 'categories')
    await page.getByTestId('catalog-categories-error').getByRole('button', { name: 'Tentar novamente' }).click()
    check('AC-ui erro: "Tentar novamente" recarrega a lista', await row(page, 'Banho e Tosa', 'ativa').waitFor({ timeout: 10000 }).then(() => true, () => false))
    await page.context().close()
  }

  // --- Celular 390 e 320.
  await narrow(browser, null, '390')
  await narrow(browser, { width: NARROW_320.width, height: NARROW_320.height }, '320')
} catch (error) {
  run.fail(error)
} finally {
  // Restaura o catálogo do seed: remove o que o spec criou e reativa o que ficou inativo.
  try {
    const state = await restoreSeed()
    const expected = Object.fromEntries(Object.entries(SEED).map(([kind, items]) => [kind, items.map(item => item.name).sort()]))
    const restored = Object.entries(state).every(([kind, items]) => JSON.stringify(items.map(item => item.name).sort()) === JSON.stringify(expected[kind]) && items.every(item => item.active))
    check('Restauração: catálogo igual ao do seed (nomes e todos ativos)', restored, JSON.stringify(state))
  } catch (error) {
    run.fail(error)
  }
  await run.finish(browser)
}
