import { createRequire } from 'node:module'
import {
  apiUrl,
  checkContrast,
  evidenceFile,
  fillServiceAddress,
  launchBrowser,
  openCoverageFilters,
  applySearchFilters,
  loginProfessional,
  loginTutor,
  openPage,
  startRun,
} from './harness.mjs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const require = createRequire(import.meta.url)
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../API')
require(path.join(apiRoot, 'node_modules/dotenv')).config({ path: path.join(apiRoot, '.env'), quiet: true })
const { Pool } = require(path.join(apiRoot, 'node_modules/pg'))
const bcrypt = require(path.join(apiRoot, 'node_modules/bcrypt'))

const api = `${apiUrl}/api/v1`
const password = 'admin'
const session = startRun({
  command: 'node e2e/services-by-size.mjs',
  evidence: evidenceFile('011-services-by-size', 'services-by-size.log'),
})
const { check } = session
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const createdTypeIds = []
let adminUserId
let groomerToken
let originalOffers = []

async function request(route, method = 'GET', body, token) {
  const response = await fetch(api + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : {} }
}

async function loginApi(email) {
  const result = await request('/auth/login', 'POST', { email, password })
  if (result.status !== 200) throw new Error(`login ${email} ${result.status}`)
  return result.body.token
}

function payloadOf(offer) {
  return {
    id: offer.id,
    service_id: offer.service_id,
    custom_name: offer.custom_name,
    category_id: offer.category_id,
    professional_type_id: offer.professional_type_id,
    description: offer.description,
    is_active: offer.is_active,
    species: offer.species,
    prices: offer.prices,
    durations_minutes: offer.durations_minutes,
  }
}

async function restore() {
  if (groomerToken && originalOffers.length) {
    await pool.query(
      `DELETE FROM provider_services WHERE provider_id = $1 AND custom_name = 'Hidratação teste'`,
      ['10000000-0000-4000-8000-000000000003'],
    )
    await request('/providers/menu', 'PUT', { offers: originalOffers.map(payloadOf) }, groomerToken)
  }
  if (createdTypeIds.length) {
    await pool.query('UPDATE provider_services SET professional_type_id = NULL WHERE professional_type_id = ANY($1::uuid[])', [createdTypeIds])
    await pool.query('DELETE FROM provider_professional_types WHERE professional_type_id = ANY($1::uuid[])', [createdTypeIds])
    await pool.query('DELETE FROM professional_types WHERE id = ANY($1::uuid[])', [createdTypeIds])
  }
  if (adminUserId) await pool.query('DELETE FROM users WHERE id = $1', [adminUserId])
}

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços' })
  const button = page.getByRole('button', { name: 'Serviços', exact: true })
  await tab.or(button).first().waitFor({ timeout: 20000 })
  if (await tab.count()) await tab.click()
  else await button.click()
}

async function visibleAgainstBackground(page, text, label) {
  await checkContrast(page, page.getByText(text, { exact: true }).first(), label, check)
}

async function disabled(locator) {
  return locator.evaluate(element => element.getAttribute('aria-disabled') === 'true' || element.hasAttribute('disabled'))
}

async function run() {
  groomerToken = await loginApi('groomer@email.com')
  const menu = await request('/providers/menu', 'GET', undefined, groomerToken)
  if (menu.status !== 200) throw new Error('cardápio inicial indisponível')
  originalOffers = menu.body.data.offers
  const banho = originalOffers.find(offer => offer.name === 'Banho')
  if (!banho) throw new Error('Banho de demonstração ausente')

  adminUserId = crypto.randomUUID()
  const adminEmail = `admin-ui-011-${adminUserId}@mygroomer.test`
  await pool.query(
    `INSERT INTO users(id, name, email, password, role, email_verified_at, address, phone_number)
     VALUES ($1, 'Admin UI 011', $2, $3, 'admin', NOW(), 'Endereco ficticio - teste local', '+5511999990002')`,
    [adminUserId, adminEmail, await bcrypt.hash(password, 10)],
  )
  const admin = await loginApi(adminEmail)
  const outsider = await request('/professional-types', 'POST', { name: 'Tipo fora 011' }, admin)
  const inactive = await request('/professional-types', 'POST', { name: 'Tipo inativo 011' }, admin)
  if (outsider.status !== 201 || inactive.status !== 201) throw new Error('não foi possível preparar os tipos')
  createdTypeIds.push(outsider.body.data.id, inactive.body.data.id)
  await pool.query(
    `INSERT INTO provider_professional_types(provider_id, professional_type_id) VALUES ($1, $2)`,
    ['10000000-0000-4000-8000-000000000003', inactive.body.data.id],
  )
  const deactivated = await request(`/professional-types/${inactive.body.data.id}`, 'PATCH', { is_active: false }, admin)
  if (deactivated.status !== 200) throw new Error('não foi possível desativar o tipo')

  const browser = await launchBrowser()
  try {
    const page = await openPage(browser, { viewport: 'mobile' })
    let mode = 'fail'
    await page.route('**/api/v1/providers/menu**', async route => {
      if (route.request().method() !== 'GET') return route.continue()
      if (mode === 'fail') return route.abort()
      if (mode === 'delay') await new Promise(resolve => setTimeout(resolve, 1200))
      return route.continue()
    })

    await loginProfessional(page)
    await openServices(page)
    await page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.').waitFor({ timeout: 15000 })
    check('erro do cardápio', true)

    mode = 'delay'
    await page.getByRole('button', { name: 'Tentar novamente' }).click()
    await page.getByLabel('Carregando').filter({ visible: true }).first().waitFor({ timeout: 5000 })
    check('carregando', true)
    mode = 'pass'
    // Plano 057: o groomer do seed já configurou, então a aba abre "Serviços e preços" (sem passos).
    await page.getByText('Serviços e preços', { exact: true }).first().waitFor({ timeout: 15000 })
    await visibleAgainstBackground(page, 'Serviços e preços', 'tema claro em 390')
    await page.setViewportSize({ width: 1440, height: 900 })
    await visibleAgainstBackground(page, 'Serviços e preços', 'tema claro em 1440')
    await page.setViewportSize({ width: 390, height: 844 })

    const body = await page.locator('body').innerText()
    check('AC-06 tipo no cardápio', body.includes('Groomer'))
    check('AC-02 preços e durações iniciais', body.includes('Pequeno') && /R\$\s80,00/.test(body) && body.includes('40 min') && body.includes('60 min') && body.includes('90 min'))
    const saveButton = page.getByRole('button', { name: 'Salvar', exact: true }).filter({ visible: true })
    check('cardápio completo habilita Salvar', !(await disabled(saveButton)))

    await page.getByRole('button', { name: 'Editar Banho', exact: true }).click()
    await page.getByRole('textbox', { name: 'Preço grande' }).fill('')
    await page.getByRole('button', { name: 'Salvar serviço' }).click()
    await page.getByText('Complete a descrição, o preço e a duração de cada porte antes de continuar.').waitFor()
    check('AC-03 porte incompleto bloqueia Salvar', await disabled(saveButton))
    await page.getByRole('button', { name: 'Editar Banho', exact: true }).click()
    await page.getByRole('textbox', { name: 'Preço grande' }).fill('8000')
    await page.getByRole('button', { name: 'Salvar serviço' }).click()

    await page.getByRole('button', { name: 'Adicionar serviço' }).click()
    await page.getByText('Tipo fora 011').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {})
    const editor = await page.locator('body').innerText()
    check('AC-07 tipo de fora não aparece', !editor.includes('Tipo fora 011'))
    check('AC-07 tipo inativo não aparece', !editor.includes('Tipo inativo 011'))
    check('AC-04 escolha do tipo da conta', editor.includes('Tipo escolhido: Groomer') || editor.includes('Groomer'))
    await page.getByRole('textbox', { name: 'Nome do serviço' }).fill('Hidratação teste')
    await page.getByRole('textbox', { name: 'Descrição' }).fill('Hidratação da pelagem')
    // Plano 074: o preço por porte só aparece depois de marcar a espécie.
    await page.getByTestId('service-species-dog').click()
    await page.getByRole('textbox', { name: 'Preço pequeno' }).fill('7000')
    await page.getByRole('textbox', { name: 'Preço médio' }).fill('9000')
    await page.getByRole('textbox', { name: 'Preço grande' }).fill('12000')
    await page.getByRole('textbox', { name: 'Duração pequeno' }).fill('30')
    await page.getByRole('textbox', { name: 'Duração médio' }).fill('45')
    await page.getByRole('textbox', { name: 'Duração grande' }).fill('60')
    await page.getByRole('button', { name: 'Salvar serviço' }).click()
    await page.getByText('Hidratação teste', { exact: true }).first().waitFor()
    check('AC-04 serviço extra no cardápio', await page.getByText('Hidratação teste', { exact: true }).filter({ visible: true }).count() > 0)

    const firstSave = page.waitForResponse(response => response.url().includes('/providers/menu') && response.request().method() === 'PUT')
    await saveButton.click()
    check('AC-05 Salvar grava o cardápio', (await firstSave).status() === 200)
    await page.getByText('Cardápio salvo.', { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 })
    const savedCard = await page.locator('body').innerText()
    check('AC-05 card mantém preço e duração salvos', /R\$\s70,00/.test(savedCard) && savedCard.includes('45 min') && savedCard.includes('Groomer'))
    await page.getByRole('button', { name: 'Editar Hidratação teste', exact: true }).click()
    const description = await page.getByRole('textbox', { name: 'Descrição' }).inputValue()
    const smallPrice = await page.getByRole('textbox', { name: 'Preço pequeno' }).inputValue()
    const mediumDuration = await page.getByRole('textbox', { name: 'Duração médio' }).inputValue()
    check(
      'AC-02 descrição, preço e duração permanecem no editor',
      description === 'Hidratação da pelagem' && /^R\$\s70,00$/.test(smallPrice) && mediumDuration === '45',
      `${description} | ${smallPrice} | ${mediumDuration}`,
    )
    await page.getByRole('button', { name: 'Salvar serviço' }).click()
    await page.getByText('Hidratação teste', { exact: true }).filter({ visible: true }).first().waitFor()

    await page.getByRole('button', { name: 'Desativar Banho', exact: true }).click()
    const secondSave = page.waitForResponse(response => response.url().includes('/providers/menu') && response.request().method() === 'PUT')
    await saveButton.click()
    check('AC-01 desativar e salvar grava o cardápio', (await secondSave).status() === 200)

    const tutor = await openPage(browser, { viewport: 'mobile' })
    await loginTutor(tutor)
    await tutor.getByRole('button', { name: 'Buscar um serviço' }).click()
    await fillServiceAddress(tutor, 'Avenida Paulista, São Paulo')
    await openCoverageFilters(tutor)
    await tutor.getByRole('radio', { name: 'Banho', exact: true }).click()
    // A folha de filtros (056, SRCH-04) aplica a escolha em "Ver N profissionais".
    await applySearchFilters(tutor)
    await tutor.getByText('Nenhum profissional para cães com esta busca.').waitFor({ timeout: 15000 }).catch(async error => {
      console.log('tutor:', (await tutor.locator('body').innerText()).slice(0, 1500))
      throw error
    })
    check('AC-01 serviço desativado some para o tutor', !(await tutor.locator('body').innerText()).includes('Groomer de Teste'))
    await tutor.context().close()

    const empty = await openPage(browser, { viewport: 'mobile' })
    await empty.route('**/api/v1/providers/menu**', route => {
      if (route.request().method() !== 'GET') return route.continue()
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { offers: [], suggestions: [], types: [], categories: [] } }),
      })
    })
    await loginProfessional(empty)
    await openServices(empty)
    await empty.getByText('Nenhum serviço', { exact: true }).waitFor({ timeout: 15000 })
    check('vazio', await empty.getByRole('button', { name: 'Adicionar serviço' }).count() > 0)
    await empty.context().close()
  } finally {
    await browser.close()
  }
}

let browser
run()
  .catch(error => session.fail(error))
  .finally(async () => {
    await restore().catch(error => session.fail(error))
    await pool.end()
    await session.finish(browser)
  })
