// Plano 058 (frontend) e 057 parte B: configuração em passos 2 a 5, envio para validação,
// "Cadastro enviado!" e a situação da validação na conta e no perfil público.
//
// Preparação: o profissional NOVO é criado pela rota pública de cadastro (`POST /auth/register`
// com `role: provider` e o cadastro completo), porque o cadastro pelo app (passo 1, com anexo)
// é coberto pelo `mix-04`/`groomer-registration` e não muda aqui. Os passos 2 a 5 do profissional
// do celular são feitos inteiros pelo app. O do desktop tem cardápio e local gravados pela API.
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apiUrl, appUrl, evidenceFile, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = '058-validacao-cadastro-profissional'
const plan057 = '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/provider-verification.mjs',
  evidence: evidenceFile(plan, 'provider-verification.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))
// As capturas do 057 vão sempre para o plano 057, mesmo com E2E_EVIDENCE_PLAN apontando para o 058.
const shot057 = async (page, name) => {
  // 057 AC-09: cada quadro capturado cabe na largura, sem rolagem horizontal.
  check(`057 AC-09 ${name} sem rolagem horizontal`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  return saveScreenshotTo057(page, name)
}
const saveScreenshotTo057 = (page, name) => saveScreenshot(page, path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../Plans', plan057, 'evidencias', `ui-review/b-${name}.png`))

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const API = `${apiUrl}/api/v1`
const password = 'LocalTest#2026'
const stamp = Date.now()
const accounts = [
  { email: `verificacao.m${stamp}@email.com`, name: 'Paula Verifica Celular' },
  { email: `verificacao.d${stamp}@email.com`, name: 'Diana Verifica Desktop' },
]
// Nenhum texto promete prazo (058 AC-06).
const DEADLINE = /prazo|dias? úte(is|l)|em até \d|\d+\s*(horas?|dias?|h)\b|24\s*h|48\s*h/i

const button = (page, name) => page.getByRole('button', { name, exact: true })

function cpf(seed) {
  const base = String(seed).padStart(9, '1').slice(-9).split('').map(Number)
  if (new Set(base).size === 1) base[0] = (base[0] + 1) % 10
  const digit = (numbers) => {
    const sum = numbers.reduce((total, value, index) => total + value * (numbers.length + 1 - index), 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  const first = digit(base)
  const second = digit([...base, first])
  return [...base, first, second].join('')
}

async function call(route, { token, method = 'GET', body } = {}) {
  const response = await fetch(API + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

async function login(email, pass = password) {
  const result = await call('/auth/login', { method: 'POST', body: { email, password: pass } })
  if (result.status !== 200) throw new Error(`login ${email}: ${result.status}`)
  return result.body.token
}

async function createProvider(account, index) {
  const types = await call('/professional-types/public')
  const typeId = types.body.data[0].id
  const result = await call('/auth/register', {
    method: 'POST',
    body: {
      name: account.name,
      email: account.email,
      phone_number: `+5511987${String(stamp).slice(-5)}${index}`.slice(0, 14),
      password,
      role: 'provider',
      accepted_terms: true,
      registration: {
        document: cpf(`${stamp}`.slice(-8) + index),
        experience: 'Atendo em domicílio há cinco anos.',
        certifications: 'Curso de banho e tosa.',
        professional_type_ids: [typeId],
        attachments: [],
      },
    },
  })
  if (![200, 201].includes(result.status)) throw new Error(`cadastro ${account.email}: ${result.status} ${JSON.stringify(result.body)}`)
  return { ...account, typeId, token: await login(account.email) }
}

async function verificationRows(adminToken, providerId) {
  const result = await call(`/admin/provider-verifications?provider_id=${providerId}`, { token: adminToken })
  if (result.status !== 200) throw new Error(`lista admin ${result.status}`)
  return result.body.data
}

async function providerIdOf(email) {
  const row = await pool.query('SELECT p.id FROM providers p JOIN users u ON u.id = p.user_id WHERE u.email = $1', [email])
  return row.rows[0]?.id
}

async function openServices(page) {
  await page.getByRole('tab', { name: 'Serviços' }).or(button(page, 'Serviços')).first().click()
}

async function waitEnabled(locator, timeout = 25000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const off = await locator.evaluate(el => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'))
    if (!off) return
    await locator.page().waitForTimeout(200)
  }
  throw new Error('botão continuou desabilitado')
}

async function visibleText(page) {
  return page.evaluate(() => document.body.innerText)
}

async function openAccount(page) {
  await button(page, 'Abrir perfil').filter({ visible: true }).first().click()
  await page.getByText('Sair da conta').or(page.getByText('Sair')).filter({ visible: true }).first().waitFor({ timeout: 20000 })
}

async function cardText(page) {
  const card = page.getByTestId('verification-status-card').filter({ visible: true }).first()
  await card.waitFor({ timeout: 15000 })
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll('[data-testid="verification-status-card"]')].filter(el => el.offsetParent)
    return cards.some(el => !/Carregando a situação/.test(el.innerText))
  }, null, { timeout: 15000 }).catch(() => {})
  return card.innerText()
}

async function openPublicProfile(page) {
  await page.getByRole('button', { name: /Perfil público/ }).filter({ visible: true }).first().click()
  await page.getByText('É isso que o tutor vê na busca.').filter({ visible: true }).first().waitFor({ timeout: 20000 })
}

// --- Celular: passos 2 a 5 inteiros pelo app ---
async function mobileFlow(browser, provider, adminToken) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(page, { email: provider.email, password })
  await openServices(page)

  // Passo 2: serviços.
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor({ timeout: 20000 })
  check('057 AC-01 passo 2 mostra "Passo 2 de 5 · Serviços" no StepProgress', await page.getByRole('progressbar', { name: 'Passo 2 de 5: Serviços' }).count() === 1)
  const menu = (await call('/providers/menu', { token: provider.token })).body.data
  await button(page, 'Adicionar serviço').click()
  await page.getByText('Preço e duração por porte', { exact: true }).waitFor({ timeout: 15000 })
  await page.getByRole('textbox', { name: 'Nome do serviço' }).fill('Banho completo')
  await page.getByRole('radio', { name: menu.categories[0].name, exact: true }).click()
  const typeRadio = page.getByRole('radio', { name: menu.types[0].name, exact: true })
  if (await typeRadio.getAttribute('aria-checked') !== 'true') await typeRadio.click()
  await page.getByRole('textbox', { name: 'Descrição' }).fill('Banho com shampoo neutro e secagem.')
  const prices = { 'Preço pequeno': ['6000', 'R$ 60,00'], 'Preço médio': ['8000', 'R$ 80,00'], 'Preço grande': ['10000', 'R$ 100,00'] }
  for (const [label, [typed]] of Object.entries(prices)) await page.getByRole('textbox', { name: label }).pressSequentially(typed)
  const shownPrices = await Promise.all(Object.keys(prices).map(label => page.getByRole('textbox', { name: label }).inputValue()))
  check('057 AC-mascara preço por porte aparece como R$ 60,00, R$ 80,00 e R$ 100,00 na digitação', shownPrices.join('|') === Object.values(prices).map(([, shown]) => shown).join('|'), shownPrices.join('|'))
  const big = page.getByRole('textbox', { name: 'Preço grande' })
  await big.fill('')
  await big.pressSequentially('20000000')
  const bigError = page.getByText('Maior que zero, até R$ 100.000,00', { exact: true })
  check('057 AC-mascara preço acima de R$ 100.000,00 é recusado com erro no campo', await big.inputValue() === 'R$ 200.000,00' && await bigError.isVisible())
  await big.fill('')
  await big.pressSequentially('10000')
  for (const [label, value] of [['Duração pequeno', '40'], ['Duração médio', '60'], ['Duração grande', '90']]) await page.getByRole('textbox', { name: label }).fill(value)
  check('057 AC-05 oferta mostra o ícone dog em três tamanhos', (await Promise.all(['small', 'medium', 'large'].map(size => page.getByTestId(`dog-${size}`).locator('svg').evaluate(el => el.getAttribute('width'))))).join('|') === '16|20|24')
  await shot057(page, 'oferta-mobile')
  await button(page, 'Salvar serviço').click()
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor()
  const offerCard = page.getByLabel('Pequeno: R$ 60,00, 40 min')
  check('057 AC-05 card do cardápio mostra preço e duração por porte', await offerCard.count() === 1)
  await shot057(page, 'servicos-passo2-mobile')
  const next = button(page, 'Continuar')
  await waitEnabled(next)
  await next.click()

  // Passo 3: área de atendimento.
  await page.getByText('Passo 3 de 5 · Local', { exact: true }).waitFor({ timeout: 20000 })
  check('057 AC-01 passo 3 mostra "Passo 3 de 5 · Local"', true)
  await page.getByRole('combobox', { name: 'Endereço-base' }).fill('Avenida Paulista, São Paulo')
  const cep = page.getByRole('textbox', { name: 'CEP' })
  await cep.pressSequentially('01310100')
  check('057 AC-mascara CEP aparece como 01310-100 na digitação', await cep.inputValue() === '01310-100', await cep.inputValue())
  const radii = await Promise.all([3, 5, 8, 10].map(km => page.getByRole('radio', { name: new RegExp(`^${km} km`) }).count()))
  check('057 AC-03 raios 3, 5, 8 e 10 km', radii.every(count => count === 1), radii.join(','))
  await page.getByRole('radio', { name: '8 km', exact: true }).click()
  const fees = await Promise.all(['Inclusa', 'Sob consulta', 'Por km'].map(label => page.getByRole('radio', { name: label, exact: true }).count()))
  check('057 AC-03 taxas Inclusa, Sob consulta e Por km', fees.every(count => count === 1))
  check('057 AC-03 valor por km fica escondido fora de Por km', await page.getByRole('textbox', { name: 'Valor por km' }).count() === 0)
  await page.getByRole('radio', { name: 'Por km', exact: true }).click()
  const perKm = page.getByRole('textbox', { name: 'Valor por km' })
  await perKm.pressSequentially('250')
  check('057 AC-03 AC-mascara valor por km aparece só em Por km, como R$ 2,50', await perKm.inputValue() === 'R$ 2,50', await perKm.inputValue())
  const selected = await page.getByRole('radio', { name: 'Por km', exact: true }).evaluate(el => {
    const cs = getComputedStyle(el)
    return `${cs.backgroundColor} ${cs.borderTopWidth} ${cs.borderTopColor}`
  })
  check('057 AC-ui taxa escolhida segue a D-04 (fundo branco, borda 2 px #492F35)', selected === 'rgb(255, 255, 255) 2px rgb(73, 47, 53)', selected)
  await page.locator('iframe[title*="Mapa do atendimento"]').waitFor({ timeout: 25000 }).catch(() => {})
  await shot057(page, 'area-passo3-por-km-mobile')
  await page.getByRole('radio', { name: 'Inclusa', exact: true }).click()
  check('057 AC-03 escolher Inclusa esconde o valor por km', await perKm.count() === 0)
  await waitEnabled(next)
  await next.click()

  // Passo 4: horários em faixas.
  await page.getByText('Passo 4 de 5 · Horários', { exact: true }).waitFor({ timeout: 20000 })
  check('057 AC-01 passo 4 mostra "Passo 4 de 5 · Horários"', true)
  await button(page, 'segunda-feira, desligado').click()
  const monEnd = page.getByRole('textbox', { name: 'Fim de segunda-feira' })
  await monEnd.fill('')
  await monEnd.pressSequentially('1200')
  check('057 AC-mascara hora aparece como 12:00 na digitação', await monEnd.inputValue() === '12:00', await monEnd.inputValue())
  await button(page, 'Adicionar faixa').click()
  check('057 AC-04 "Adicionar faixa" some com duas faixas', await button(page, 'Adicionar faixa').count() === 0)
  await page.getByRole('textbox', { name: 'Início da faixa 2 de segunda-feira' }).pressSequentially('1330')
  await page.getByRole('textbox', { name: 'Fim da faixa 2 de segunda-feira' }).pressSequentially('1800')
  await button(page, 'terça-feira, desligado').click()
  await page.getByText('Terça-feira', { exact: true }).first().waitFor()
  await button(page, 'Dia anterior').click()
  check('057 AC-04 "Dia anterior" volta para segunda-feira', await page.getByText('Segunda-feira', { exact: true }).first().isVisible())
  await button(page, 'Próximo dia').click()
  check('057 AC-04 "Próximo dia" vai para terça-feira', await page.getByText('Terça-feira', { exact: true }).first().isVisible())
  await button(page, 'Dia anterior').click()
  await page.getByRole('button', { name: 'Copiar as faixas de segunda-feira para os outros dias ligados' }).click()
  check('057 AC-04 "Copiar para todos" copia as duas faixas para a terça', await page.getByRole('button', { name: 'Editar terça-feira: 09:00–12:00 e 13:30–18:00' }).count() === 1)
  await page.getByRole('radio', { name: '30 minutos', exact: true }).click()
  await page.getByText('Dias de trabalho').filter({ visible: true }).first().scrollIntoViewIfNeeded()
  await shot057(page, 'horarios-passo4-mobile')
  await waitEnabled(next)
  await next.click()

  // Passo 5: revisão.
  await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).waitFor({ timeout: 20000 })
  const providerId = await providerIdOf(provider.email)
  const mon = (await pool.query('SELECT start_minute, end_minute, break_start_minute, break_end_minute FROM provider_weekdays WHERE provider_id = $1 AND weekday = 0', [providerId])).rows[0]
  check('057 AC-04 duas faixas gravadas como início 09:00, fim 18:00 e intervalo 12:00–13:30', mon && mon.start_minute === 540 && mon.end_minute === 1080 && mon.break_start_minute === 720 && mon.break_end_minute === 810, JSON.stringify(mon))
  check('057 AC-01 passo 5 mostra "Passo 5 de 5 · Revisão"', true)
  check('058 AC-01 revisão mostra a nota "A validação é feita por pessoas reais"', await page.getByText('A validação é feita por pessoas reais.', { exact: true }).isVisible())
  const send = button(page, 'Enviar para validação')
  check('058 AC-01 revisão mostra o botão "Enviar para validação"', await send.isVisible())
  check('058 AC-06 revisão não promete prazo', !DEADLINE.test(await visibleText(page)))
  await page.getByTestId('validation-note').scrollIntoViewIfNeeded()
  await shot(page, 'revisao-enviar-mobile')
  await shot057(page, 'revisao-passo5-mobile')

  // 409 vira mensagem visível (resposta simulada só neste clique).
  const conflict = 'Conclua o cadastro profissional antes de enviar para validação.'
  await page.route('**/providers/me/verification-request', route => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ success: false, message: conflict }) }))
  await send.click()
  const alert = page.getByRole('alert').filter({ hasText: conflict })
  await alert.first().waitFor({ timeout: 10000 }).catch(() => {})
  check('058 AC-01 erro 409 do envio aparece como mensagem visível', await alert.count() === 1)
  await shot(page, 'revisao-erro-409-mobile')
  await page.unroute('**/providers/me/verification-request')

  await send.click()
  await page.getByRole('heading', { name: 'Cadastro enviado!' }).waitFor({ timeout: 20000 })
  check('058 AC-01 o envio mostra "Cadastro enviado!" no SuccessHero', await page.getByTestId('setup-sent-band').isVisible())
  check('058 AC-06 texto do canvas, sem prazo', await page.getByText('Nossa equipe vai revisar seus dados. Você recebe a resposta por e-mail.', { exact: true }).isVisible() && !DEADLINE.test(await visibleText(page)))
  const actions = await Promise.all([
    page.getByRole('button', { name: 'Ver como o tutor vai te encontrar. Prévia do seu perfil público' }).count(),
    button(page, 'Ajustar serviços e preços').count(),
    button(page, 'Revisar horários').count(),
    button(page, 'Ir para a agenda').count(),
  ])
  check('057 AC-02 "Cadastro enviado!" leva à prévia, aos serviços, aos horários e à agenda', actions.every(count => count === 1), actions.join(','))
  await shot(page, 'cadastro-enviado-mobile')
  await shot057(page, 'cadastro-enviado-mobile')

  let rows = await verificationRows(adminToken, providerId)
  check('058 AC-01 o envio grava um pedido em análise', rows.length === 1 && rows[0].status === 'pending', JSON.stringify(rows.map(row => row.status)))
  const again = await call('/providers/me/verification-request', { token: provider.token, method: 'POST' })
  rows = await verificationRows(adminToken, providerId)
  check('058 AC-01 reenviar sem mudança responde 200 e não duplica o pedido', again.status === 200 && again.body.data.status === 'pending' && rows.length === 1, `${again.status} ${rows.length}`)

  await page.getByRole('button', { name: 'Ver como o tutor vai te encontrar. Prévia do seu perfil público' }).click()
  await page.getByText('Prévia como tutor').filter({ visible: true }).first().waitFor({ timeout: 20000 })
  check('057 AC-02 a ação da prévia abre "Prévia como tutor"', true)
  // A captura espera o perfil: o aviso só existe depois do carregamento.
  await page.getByText('Você está vendo o perfil como o tutor vê na busca. Nada aqui pode ser editado.', { exact: true }).filter({ visible: true }).waitFor({ timeout: 20000 })
  await shot057(page, 'previa-tutor-mobile')

  // Situação na conta e no perfil público.
  await page.goto(appUrl)
  await page.getByText('Agenda do profissional').waitFor({ timeout: 30000 })
  await openAccount(page)
  const accountPending = await cardText(page).catch(() => '')
  check('058 AC-02 conta mostra "Em análise"', accountPending.includes('Em análise'), accountPending.slice(0, 120))
  await shot(page, 'conta-em-analise-mobile')
  await openPublicProfile(page)
  const publicPending = await cardText(page)
  check('058 AC-02 perfil público mostra "Em análise"', publicPending.includes('Em análise'))
  check('058 AC-06 situação em análise sem prazo', !DEADLINE.test(publicPending))
  await shot(page, 'perfil-publico-em-analise-mobile')
  await shot057(page, 'perfil-publico-mobile')

  const approved = await call(`/admin/provider-verifications/${rows[0].id}/approve`, { token: adminToken, method: 'POST' })
  check('058 AC-03 admin aprova o pedido', approved.status === 200 && approved.body.data.status === 'approved')
  await page.reload()
  await page.getByText('Agenda do profissional').or(page.getByText('É isso que o tutor vê na busca.')).first().waitFor({ timeout: 30000 })
  if (!(await page.getByText('É isso que o tutor vê na busca.').filter({ visible: true }).count())) {
    await openAccount(page)
    await openPublicProfile(page)
  }
  const publicApproved = await cardText(page)
  check('058 AC-02 perfil público mostra "Aprovado" depois da aprovação', publicApproved.includes('Aprovado'))
  check('014 selo Verificado aparece depois da aprovação', await page.getByText('Verificado', { exact: true }).filter({ visible: true }).count() > 0)
  await shot(page, 'perfil-publico-aprovado-mobile')
  await page.goBack().catch(() => {})
  await button(page, 'Abrir perfil').filter({ visible: true }).count() && await openAccount(page).catch(() => {})
  const accountApproved = await cardText(page).catch(() => '')
  check('058 AC-02 conta mostra "Aprovado" depois da aprovação', accountApproved.includes('Aprovado'), accountApproved.slice(0, 120))
  await shot(page, 'conta-aprovado-mobile')

  // "Com pendência" e o motivo: a devolução real exige outro pedido pendente, então a resposta da situação é simulada.
  const reason = 'Envie uma foto legível do documento.'
  await page.route('**/api/v1/providers/me/verification', route => route.request().method() !== 'GET' ? route.continue() : route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: { status: 'changes_requested', submitted_at: new Date().toISOString(), decided_at: new Date().toISOString(), reason } }),
  }))
  await page.reload()
  await page.getByText('Agenda do profissional').or(page.getByText('Gerencie sua conta')).first().waitFor({ timeout: 30000 })
  if (!(await page.getByTestId('verification-status-card').filter({ visible: true }).count())) await openAccount(page)
  const returned = await cardText(page)
  check('058 AC-02 conta mostra "Com pendência" com o motivo', returned.includes('Com pendência') && returned.includes(reason), returned.slice(0, 200))
  check('058 AC-06 situação com pendência sem prazo', !DEADLINE.test(returned))
  await shot(page, 'conta-com-pendencia-mobile')
  await page.context().close()
}

// --- Desktop: cardápio e local pela API; horários, revisão e envio pelo app ---
async function desktopFlow(browser, provider, adminToken) {
  const menu = (await call('/providers/menu', { token: provider.token })).body.data
  const saved = await call('/providers/menu', {
    token: provider.token,
    method: 'PUT',
    body: { offers: [{ service_id: null, custom_name: 'Banho e tosa', category_id: menu.categories[0].id, professional_type_id: menu.types[0].id, description: 'Banho e tosa higiênica.', is_active: true, prices: { small: 90, medium: 120, large: 150 }, durations_minutes: { small: 80, medium: 120, large: 150 } }] },
  })
  if (saved.status !== 200) throw new Error(`menu ${saved.status} ${JSON.stringify(saved.body)}`)
  const preview = await call(`/providers/service-location/preview?address=${encodeURIComponent('Avenida Paulista, São Paulo')}&postal_code=01310100`, { token: provider.token })
  const point = preview.body?.data ?? {}
  const located = await call('/providers/service-location', {
    token: provider.token,
    method: 'PUT',
    body: { address: 'Avenida Paulista, São Paulo', postal_code: '01310100', complement: null, radius_km: 5, travel_fee_mode: 'on_request', travel_fee_per_km: null, ...(point.latitude ? { latitude: point.latitude, longitude: point.longitude } : {}) },
  })
  if (located.status !== 200) throw new Error(`local ${located.status} ${JSON.stringify(located.body)}`)

  const page = await openPage(browser, { viewport: 'desktop' })
  await loginProfessional(page, { email: provider.email, password })
  await openServices(page)
  await page.getByText('Passo 2 de 5 · Serviços', { exact: true }).waitFor({ timeout: 20000 })
  await shot057(page, 'servicos-passo2-desktop')
  const next = button(page, 'Continuar')
  await waitEnabled(next)
  await next.click()
  await page.getByText('Passo 3 de 5 · Local', { exact: true }).waitFor({ timeout: 20000 })
  await page.locator('iframe[title*="Mapa do atendimento"]').waitFor({ timeout: 25000 }).catch(() => {})
  await shot057(page, 'area-passo3-desktop')
  await waitEnabled(next)
  await next.click()
  await page.getByText('Passo 4 de 5 · Horários', { exact: true }).waitFor({ timeout: 20000 })
  await button(page, 'quarta-feira, desligado').click()
  await page.getByRole('radio', { name: '45 minutos', exact: true }).click()
  await shot057(page, 'horarios-passo4-desktop')
  await next.click()
  await page.getByText('Passo 5 de 5 · Revisão', { exact: true }).waitFor({ timeout: 20000 })
  check('058 AC-ui desktop: revisão com nota e botão, sem rolagem horizontal', await page.getByText('A validação é feita por pessoas reais.', { exact: true }).isVisible() && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.getByTestId('validation-note').scrollIntoViewIfNeeded()
  await shot(page, 'revisao-enviar-desktop')
  await shot057(page, 'revisao-passo5-desktop')
  await button(page, 'Enviar para validação').click()
  await page.getByRole('heading', { name: 'Cadastro enviado!' }).waitFor({ timeout: 20000 })
  check('058 AC-01 desktop: "Cadastro enviado!" depois do envio', true)
  await shot(page, 'cadastro-enviado-desktop')
  await shot057(page, 'cadastro-enviado-desktop')
  await button(page, 'Ir para a agenda').click()
  await page.getByText('Agenda do profissional').filter({ visible: true }).first().waitFor({ timeout: 20000 })
  check('057 AC-02 "Ir para a agenda" abre a agenda (BookingsTab)', true)

  await openAccount(page)
  const accountPending = await cardText(page).catch(() => '')
  check('058 AC-02 desktop: conta mostra "Em análise"', accountPending.includes('Em análise'), accountPending.slice(0, 120))
  await shot(page, 'conta-em-analise-desktop')
  await openPublicProfile(page)
  check('058 AC-02 desktop: perfil público mostra "Em análise"', (await cardText(page)).includes('Em análise'))
  await shot(page, 'perfil-publico-em-analise-desktop')
  await shot057(page, 'perfil-publico-desktop')

  const providerId = await providerIdOf(provider.email)
  const rows = await verificationRows(adminToken, providerId)
  await call(`/admin/provider-verifications/${rows[0].id}/approve`, { token: adminToken, method: 'POST' })
  await page.reload()
  await page.getByText('Agenda do profissional').or(page.getByText('É isso que o tutor vê na busca.')).first().waitFor({ timeout: 30000 })
  if (!(await page.getByText('É isso que o tutor vê na busca.').filter({ visible: true }).count())) {
    await openAccount(page)
    await openPublicProfile(page)
  }
  check('058 AC-02 desktop: perfil público mostra "Aprovado"', (await cardText(page)).includes('Aprovado'))
  await shot(page, 'perfil-publico-aprovado-desktop')
  await page.goBack().catch(() => {})
  await page.waitForTimeout(800)
  const accountApproved = await cardText(page).catch(() => '')
  check('058 AC-02 desktop: conta mostra "Aprovado"', accountApproved.includes('Aprovado'), accountApproved.slice(0, 120))
  await shot(page, 'conta-aprovado-desktop')
  await page.context().close()
}

let browser
try {
  const adminToken = await login('admin@email.com', 'admin')
  const mobile = await createProvider(accounts[0], 1)
  const desktop = await createProvider(accounts[1], 2)
  browser = await launchBrowser()
  await mobileFlow(browser, mobile, adminToken)
  await desktopFlow(browser, desktop, adminToken)
} catch (error) {
  run.fail(error)
} finally {
  await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [accounts.map(account => account.email)]).catch(error => run.fail(error))
  await pool.end().catch(() => {})
  await run.finish(browser)
}
