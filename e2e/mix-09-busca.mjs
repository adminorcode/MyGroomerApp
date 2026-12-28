import { readFileSync } from 'node:fs'
import { apiUrl, applySearchFilters, evidenceFile, fillServiceAddress, gateRoute, launchBrowser, loginTutor, openCoverageFilters, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '056-telas-tutor-v11'
const api = `${apiUrl}/api/v1`
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-09-busca.mjs',
  evidence: evidenceFile(plan, 'mix-09-busca.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))

// v1.1 (plano 056, quadro Tela-Busca-v11 e seleção D-04 do 053).
const SUPPORT = 'rgb(0, 122, 119)' // support.default (preço)
const TEXT = 'rgb(73, 47, 53)' // text.primary (título e seleção D-04)
const LINK = 'rgb(176, 18, 86)' // action.link
const BORDER_SUBTLE = 'rgb(230, 222, 218)' // border.subtle
const WHITE = 'rgb(255, 255, 255)' // surface.default
const CANVAS = 'rgb(247, 243, 241)' // surface.canvas
const ERROR = 'rgb(140, 58, 34)' // feedback.error

// Caixa pintada do chip (a área de toque externa é transparente; a borda fica dentro).
async function chipBox(locator) {
  return locator.evaluate(el => {
    const node = [el, ...el.querySelectorAll('*')].find(child => parseFloat(getComputedStyle(child).borderTopWidth) >= 1)
    if (!node) return null
    const cs = getComputedStyle(node)
    const label = [...node.querySelectorAll('*')].find(child => child.childElementCount === 0 && child.textContent.trim().length > 1)
    return { background: cs.backgroundColor, border: cs.borderTopColor, width: cs.borderTopWidth, text: label ? getComputedStyle(label).color : '', family: label ? getComputedStyle(label).fontFamily : '' }
  })
}

const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = values => values.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const ratio = (foreground, background) => {
  const values = [luminance(rgb(foreground)), luminance(rgb(background))].sort((a, b) => b - a)
  return (values[0] + .05) / (values[1] + .05)
}

async function styleOf(locator) {
  return locator.evaluate(el => {
    const cs = getComputedStyle(el)
    return {
      color: cs.color,
      background: cs.backgroundColor,
      border: cs.borderTopColor,
      borderWidth: cs.borderTopWidth,
      radius: cs.borderRadius,
      minHeight: cs.minHeight,
    }
  })
}

async function textColor(locator, text) {
  return locator.getByText(text, { exact: true }).first().evaluate(el => getComputedStyle(el).color)
}

// Primeiro ancestral com fundo não transparente: a faixa teal do cabeçalho.
async function enclosingBackground(locator) {
  return locator.evaluate(el => {
    for (let node = el; node; node = node.parentElement) {
      const background = getComputedStyle(node).backgroundColor
      if (background !== 'rgba(0, 0, 0, 0)') return background
    }
    return ''
  })
}

// Cenário de dados: o groomer de teste atende o endereço da Avenida Paulista (mesmo fixture do tutor-search).
async function apiLogin(email) {
  const response = await fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'admin' }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(`login ${email}`)
  return body.token
}

async function apiJson(route, token, method = 'GET', payload) {
  const response = await fetch(api + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(`${method} ${route} ${response.status} ${JSON.stringify(body)}`)
  return body
}

function locationPayload(location) {
  return {
    address: location.address,
    postal_code: location.postal_code,
    complement: location.complement,
    latitude: location.latitude,
    longitude: location.longitude,
    radius_km: location.radius_km,
    travel_fee_mode: location.travel_fee_mode,
    travel_fee_per_km: location.travel_fee_per_km,
  }
}

async function flow(browser) {
  const gate = { fail: false, delayMs: 0 }
  const page = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(page, '**/api/v1/providers/coverage**', gate)
  await loginTutor(page)
  await page.getByRole('button', { name: 'Buscar um serviço' }).click()
  await page.getByRole('button', { name: 'Filtros, 1 aplicado', exact: true }).waitFor()

  // --- Cabeçalho e filtros recolhidos (tela 09) ---
  const heading = page.getByText('Quem atende', { exact: true }).first()
  const headingColor = await heading.evaluate(el => getComputedStyle(el).color)
  const headingBand = await enclosingBackground(heading)
  check('v1.1 título Quem atende sem faixa teal, sobre o canvas', headingBand === CANVAS, headingBand)
  check('v1.1 título Quem atende em text.primary com contraste 4,5:1 ou mais', headingColor === TEXT && ratio(headingColor, CANVAS) >= 4.5, `${headingColor} ${ratio(headingColor, CANVAS).toFixed(2)}`)
  check('Q1 botão Voltar tem rótulo acessível na faixa', await page.getByRole('button', { name: 'Voltar', exact: true }).count() === 1)
  check('AC-08 filtros começam fechados', await page.getByRole('radio', { name: 'Modalidade' }).count() === 0 && await page.getByText('Modalidade', { exact: true }).count() === 0)
  check('AC-02 a lista não depende do botão Buscar', await page.getByRole('button', { name: 'Buscar', exact: true }).count() === 0)
  const filterButton = page.getByRole('button', { name: 'Filtros, 1 aplicado', exact: true })
  const filterStyle = await styleOf(filterButton)
  check('AC-07 pílula Filtros tem alvo de 44 pt (touch v1.1) e borda de 2 pt com filtro aplicado', parseFloat(filterStyle.minHeight) >= 44 && filterStyle.borderWidth === '2px', `${filterStyle.minHeight} ${filterStyle.borderWidth}`)
  await shot(page, 'mix-09-vazio')

  // --- Endereço salvo: a lista carrega sozinha, sem campo de endereço e sem mapa ---
  await fillServiceAddress(page, 'Avenida Paulista, São Paulo')
  await page.getByRole('button', { name: /Groomer de Teste/ }).first().waitFor({ timeout: 20000 })
  check('AC-08 com endereço a lista aparece sem filtro obrigatório', await page.getByRole('button', { name: /Groomer de Teste/ }).count() > 0)
  check('AC-07 não há campo de endereço para digitar', await page.getByRole('combobox', { name: 'Endereço do atendimento' }).count() === 0)
  check('AC-B com endereço escolhido não há mapa do atendimento', await page.getByTitle(/Mapa do atendimento/).count() === 0)
  await shot(page, 'mix-09-erro-validacao')
  await page.getByRole('button', { name: 'Trocar endereço', exact: true }).click()
  check('AC-E Trocar mostra os endereços salvos', await page.getByRole('button', { name: /Padrão, selecionado/ }).count() === 1)
  await page.getByRole('button', { name: 'Fechar troca de endereço', exact: true }).click()
  await shot(page, 'mix-09-endereco-trocar')

  // --- Painel desce ao tocar em Filtros; chip selecionado em rosa, o outro com contorno ---
  await openCoverageFilters(page)
  const groupLabelColor = await textColor(page, 'Modalidade')
  check('R5 rótulo de grupo com contraste 4,5:1 ou mais sobre o canvas', ratio(groupLabelColor, CANVAS) >= 4.5, `${groupLabelColor} ${ratio(groupLabelColor, CANVAS).toFixed(2)}:1`)
  await page.getByRole('radio', { name: 'Banho', exact: true }).click()
  const selected = page.getByRole('radio', { name: 'Banho, selecionado', exact: true })
  await selected.waitFor()
  const selectedBox = await chipBox(selected)
  check('AC-03 D-04 serviço selecionado: fundo branco, borda 2 px text.primary e texto 800', selectedBox?.background === WHITE && selectedBox?.border === TEXT && selectedBox?.width === '2px' && /ExtraBold/.test(selectedBox?.family ?? ''), JSON.stringify(selectedBox))
  const unselectedBox = await chipBox(page.getByRole('radio', { name: 'Tosa', exact: true }))
  check('v1.1 serviço não selecionado: branco com borda 1 px, nunca rosa claro', unselectedBox?.background === WHITE && unselectedBox?.width === '1px', JSON.stringify(unselectedBox))
  // Plano 056 (SRCH-04): a folha aplica pelo "Ver N profissionais".
  await applySearchFilters(page)

  // --- Resultados: avatar, preço e cartão ---
  const profile = page.getByRole('button', { name: /Groomer de Teste/ })
  await profile.waitFor({ timeout: 15000 })
  const cardStyle = await profile.evaluate(el => {
    let node = el.parentElement
    while (node) {
      const style = getComputedStyle(node)
      if (style.borderTopWidth === '1px') {
        return { radius: style.borderRadius, borderWidth: style.borderTopWidth, background: style.backgroundColor, avatar: node.querySelector('[data-testid^="avatar"], [aria-label^="Avatar"]') !== null || [...node.querySelectorAll('*')].some(child => parseFloat(getComputedStyle(child).borderTopLeftRadius) >= 20 && parseFloat(getComputedStyle(child).width) >= 40) }
      }
      node = node.parentElement
    }
    return null
  })
  check('v1.1 cartão do profissional com raio 12 e borda 1 pt', cardStyle?.radius === '12px' && cardStyle?.borderWidth === '1px' && cardStyle?.background === WHITE, JSON.stringify(cardStyle))
  check('v1.1 avatar do profissional presente no cartão', cardStyle?.avatar === true, JSON.stringify(cardStyle))
  const priceColor = await page.getByText(/^R\$/).first().evaluate(el => getComputedStyle(el).color)
  check('v1.1 preço do profissional em support.default sobre branco', priceColor === SUPPORT && ratio(priceColor, WHITE) >= 4.5, priceColor)
  await shot(page, 'mix-09-resultados')

  // --- Carregando: indicador com texto ---
  // A folha já conta o rascunho com a mesma busca (cache): o carregando aparece numa busca nova pelo texto.
  gate.delayMs = 1500
  await page.getByRole('textbox', { name: 'Profissional, serviço ou tipo de atendimento' }).first().fill('Groomer')
  await page.getByText('Buscando profissionais', { exact: true }).waitFor({ timeout: 5000 })
  check('AC-08 carregando mostra indicador com texto', await page.getByText('Buscando profissionais', { exact: true }).isVisible())
  await page.getByText('Buscando profissionais', { exact: true }).scrollIntoViewIfNeeded()
  await shot(page, 'mix-09-carregando')
  gate.delayMs = 0
  await page.getByText('Buscando profissionais', { exact: true }).waitFor({ state: 'hidden', timeout: 15000 })
  await page.getByRole('button', { name: /Groomer de Teste/ }).waitFor({ timeout: 15000 })

  // --- Erro de rede: mensagem em texto e ação de nova tentativa ---
  gate.fail = true
  await fillServiceAddress(page, 'Avenida Paulista, 1000, São Paulo')
  await page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.').waitFor({ timeout: 15000 })
  check('AC-08 erro de busca tem mensagem em texto e ação Tentar novamente', await page.getByRole('button', { name: 'Tentar novamente', exact: true }).isVisible())
  await shot(page, 'mix-09-erro')
  gate.fail = false
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await page.getByRole('button', { name: /Groomer de Teste/ }).waitFor({ timeout: 15000 })
  check('AC-08 tentar novamente recupera os resultados', await page.getByRole('button', { name: /Groomer de Teste/ }).count() === 1)

  // --- Sem HEX literal e sem componentes legados na tela ---
  const source = readFileSync(new URL('../screens/customer/TutorSearchScreen.tsx', import.meta.url), 'utf8')
  check('AC-10 tela de busca sem HEX literal', !/#[0-9a-fA-F]{3,8}\b/.test(source))
  check('AC-14 tela de busca sem BoameBtn, Input, BookingCard ou StatusBadge', !/BoameBtn|\bInput\b|BookingCard|StatusBadge/.test(source))
}

let browser
let restoreLocation
try {
  const groomer = await apiLogin('groomer@email.com')
  const current = await apiJson('/providers/service-location', groomer)
  restoreLocation = () => apiJson('/providers/service-location', groomer, 'PUT', locationPayload(current.data))
  await apiJson('/providers/service-location', groomer, 'PUT', {
    address: 'Avenida Paulista, São Paulo',
    postal_code: '01310100',
    complement: null,
    radius_km: 8,
    travel_fee_mode: 'included',
    travel_fee_per_km: null,
  })
  browser = await launchBrowser()
  await flow(browser)
} catch (error) {
  run.fail(error)
} finally {
  if (typeof restoreLocation === 'function') await restoreLocation().catch(error => run.fail(error))
  await run.finish(browser)
}
