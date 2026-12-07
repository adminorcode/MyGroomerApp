import { appUrl as base, evidenceFile, fixtures, launchBrowser, openPage, startRun, openAccount } from './harness.mjs'

const tutor = fixtures.tutor
const groomer = fixtures.groomer
const session = startRun({
  command: 'node e2e/localize-brazil.mjs',
  evidence: evidenceFile('018-localize-brazil', 'localize-brazil.log'),
})
const { check } = session

async function textOf(page) {
  return page.locator('body').innerText()
}

function moneyOk(value) {
  return /R\$\s*[\d.]*,\d{2}/.test(value) && !/\bGHS\b/.test(value)
}

function dateOk(value) {
  return /(dom|seg|ter|qua|qui|sex|sáb)\.?/i.test(value)
    && /(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?/i.test(value)
}

// Rendimentos (canvas G-Earnings, v1.1) mostra "6 de nov 2026", sem dia da semana.
function monthDateOk(value) {
  return /\b\d{1,2}\s+de\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/i.test(value) && !/\b(Jan|Feb|Apr|May|Aug|Sep|Oct|Dec)\b/.test(value)
}

async function openLogin(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.getByText('Entrar', { exact: true }).waitFor({ timeout: 20000 })
}

async function signIn(page, account) {
  await openLogin(page)
  await page.getByRole('textbox', { name: 'E-mail' }).fill(account.email)
  await page.getByRole('textbox', { name: 'Senha' }).fill(account.password)
  await page.getByText('Entrar', { exact: true }).click()
  await page.getByRole('tab', { name: 'Conta', exact: true }).first().waitFor({ timeout: 20000 })
}

async function run() {
  const browser = await launchBrowser()
  const page = await openPage(browser, { viewport: 'desktop' })

  await openLogin(page)
  let body = await textOf(page)
  check('AC-01 login em português', body.includes('E-mail') && body.includes('Senha') && body.includes('Não tem uma conta?'))
  check('AC-02 login sem GHS', !/\bGHS\b/.test(body))

  await page.getByText('Entrar', { exact: true }).click()
  await page.getByText('A senha é obrigatória').waitFor({ timeout: 10000 })
  body = await textOf(page)
  check('AC-01 validação do login', body.includes('Informe um e-mail válido') && body.includes('A senha é obrigatória'))

  await page.getByRole('textbox', { name: 'E-mail' }).fill('tutor@email.com')
  await page.getByRole('textbox', { name: 'Senha' }).fill('senha-errada')
  await page.getByText('Entrar', { exact: true }).click()
  await page.getByText('E-mail ou senha inválidos').waitFor({ timeout: 15000 })
  check('AC-01 erro de API no login', true)

  await page.getByText('Não tem uma conta? Cadastre-se').click()
  await page.getByRole('button', { name: 'Sou tutor' }).click()
  await page.getByRole('button', { name: 'Criar conta' }).waitFor()
  const phone = page.getByRole('textbox', { name: 'Telefone' })
  const placeholder = await phone.getAttribute('placeholder')
  body = await textOf(page)
  check('AC-01 cadastro em português', body.includes('Nome completo') && body.includes('Telefone') && body.includes('Aceito os termos e a política de privacidade') && body.includes('Criar conta'))
  // v1.1 (canvas A-TutorRegister): o placeholder é um exemplo de celular brasileiro com DDD.
  check('AC-03 telefone nasce em formato brasileiro', /^\(\d{2}\) 9\d{4}-\d{4}$/.test(placeholder ?? ''), placeholder ?? '')
  check('AC-03 telefone não abre em Gana', !/Ghana|\+233|\bGH\b/.test(body) && !/Ghana|\+233/.test(placeholder ?? ''))

  await signIn(page, tutor)
  await page.getByRole('heading', { name: 'Categorias', exact: true }).waitFor()
  body = await textOf(page)
  check('AC-01 abas em português', body.includes('Início') && body.includes('Agendamentos') && body.includes('Mensagens'))
  check('AC-05 cards fixos em inglês e GHS ausentes', !/Premium Car Wash|Deep Home Cleaning|Office Cleaning|From GHS/.test(body))
  // Seção 'Categorias' usa caixa-alta por CSS (eyebrow, plano 027): comparação sem diferenciar maiúsculas.
  check('AC-05 home restante em português', body.includes('Buscar banho, tosa, hidratação…') && /categorias/i.test(body) && body.includes('Banho e Tosa'))
  check('AC-02 home sem GHS', !/\bGHS\b/.test(body))

  await page.route('**/api/v1/bookings**', route => route.abort())
  await page.getByText('Agendamentos', { exact: true }).click()
  await page.getByText('Não foi possível carregar os agendamentos.').waitFor({ timeout: 15000 })
  check('AC-06 erro de agendamentos em português', true)
  await page.unroute('**/api/v1/bookings**')
  // O Início também lê os agendamentos (próximo atendimento): o atraso entra antes do recarregamento
  // para que a lista ainda esteja carregando quando a aba abrir.
  let delayed = false
  await page.route('**/api/v1/bookings**', async route => {
    delayed = true
    await new Promise(resolve => setTimeout(resolve, 4000))
    await route.continue().catch(() => {})
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: 'Categorias', exact: true }).waitFor({ timeout: 20000 })
  await page.getByText('Agendamentos', { exact: true }).click()
  await page.getByText('Meus agendamentos').waitFor({ timeout: 10000 })
  const cardsDuringLoad = await page.getByText(/^com Groomer de Teste/).count()
  check('AC-06 carregamento segura a lista', cardsDuringLoad === 0 && delayed)
  await page.getByText(/^com Groomer de Teste/).first().waitFor({ timeout: 20000 })
  await page.unroute('**/api/v1/bookings**')

  body = await textOf(page)
  check('AC-02 preço em real', moneyOk(body), body.match(/R\$[^\n]{0,20}|GHS[^\n]{0,20}/)?.[0] ?? 'sem preço')
  check('AC-04 data do card em pt-BR', dateOk(body), body.split('\n').find(line => /2026|2025/.test(line)) ?? 'sem data')
  check('AC-01 lista de agendamentos', body.includes('Aguardando confirmação') || body.includes('Confirmado') || body.includes('Concluído'))

  await page.getByText('Pagamento pendente', { exact: true }).click()
  await page.getByText('Nenhum agendamento com este filtro').waitFor({ timeout: 15000 })
  check('AC-06 vazio em português', true)

  await page.getByText('Todos', { exact: true }).click()
  await page.getByText(/^com Groomer de Teste/).first().waitFor({ timeout: 15000 })
  await page.getByText(/^com Groomer de Teste/).first().click()
  await page.getByText('Detalhe do agendamento').waitFor({ timeout: 15000 })
  body = await textOf(page)
  check('AC-04 data do detalhe em pt-BR', dateOk(body))
  check('AC-02 preço do detalhe em real', moneyOk(body))
  check('AC-01 detalhe em português', body.includes('Agendado') && body.includes('Local') && body.includes('Valor estimado'))

  page.once('dialog', async dialog => {
    check('AC-01 confirmação de saída', dialog.message().includes('Tem certeza de que quer sair?'))
    await dialog.accept()
  })
  await openAccount(page)
  await page.getByText('Sair', { exact: true }).click()
  await page.getByRole('button', { name: 'Entrar', exact: true }).waitFor({ timeout: 15000 })

  await signIn(page, groomer)
  // D-NAV-02: Rendimentos abre pela linha no topo da Conta.
  await openAccount(page)
  await page.getByTestId('profile-earnings-row').filter({ visible: true }).first().click()
  await page.getByText('Total recebido', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  body = await textOf(page)
  check('AC-01 rendimentos em português', body.includes('Histórico de repasses') || body.includes('Nenhum repasse ainda'))
  check('AC-02 rendimentos em real', moneyOk(body))
  check('AC-04 data de rendimento em pt-BR', monthDateOk(body) || body.includes('Nenhum repasse ainda'), body.split('\n').filter(line => /·/.test(line)).join(' | ').slice(0, 300))

  await page.getByText('Agenda', { exact: true }).click()
  await page.getByText('Agenda do profissional', { exact: true }).waitFor({ timeout: 15000 })
  body = await textOf(page)
  check('AC-01 painel do groomer', body.includes('Agenda do profissional') && body.includes('Hoje') && body.includes('Bloquear horário'))
  check('AC-02 card do groomer em real', !/\bGHS\b/.test(body) && (moneyOk(body) || body.includes('atendimento') || body.includes('Não há atendimentos')))

  await page.context().close()

  const mobile = await openPage(browser, { viewport: 'mobile', colorScheme: 'dark' })
  await openLogin(mobile)
  body = await textOf(mobile)
  check('AC-01 login no celular escuro', body.includes('Entrar') && body.includes('E-mail'))
  await signIn(mobile, tutor)
  await mobile.getByRole('heading', { name: 'Categorias', exact: true }).waitFor()
  body = await textOf(mobile)
  check('AC-05 home no celular escuro sem GHS', !/\bGHS\b|Premium Car Wash/.test(body) && /categorias/i.test(body))
  const homeColor = await mobile.getByRole('heading', { name: 'Categorias', exact: true }).evaluate(node => getComputedStyle(node).color)
  check('AC-06 texto da home escura permanece visível', homeColor !== 'rgba(0, 0, 0, 0)' && homeColor !== 'transparent', homeColor)
  await mobile.context().close()
  console.log(JSON.stringify({ passed: session.failures.length === 0, failures: session.failures }))
  await session.finish(browser)
}

run().catch(async (error) => {
  session.fail(error)
  await session.finish()
})
