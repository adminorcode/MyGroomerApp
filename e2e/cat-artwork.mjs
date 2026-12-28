// Plano 074 — ilustrações de gato ao lado das de cão: boas-vindas, cadastro, início, agendamentos, perfil e avaliação.
// Uso: E2E_SLOT=<n> node --import ./e2e/preload.mjs e2e/cat-artwork.mjs
import { evidenceFile, fillServiceAddress, launchBrowser, loginTutor, openPage, openRegistrationWelcome, saveScreenshot, startRun } from './harness.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '074-cat-species'
const run = startRun({ command: 'node --import ./e2e/preload.mjs e2e/cat-artwork.mjs', evidence: evidenceFile(plan, 'cat-artwork.log') })
const { check } = run

// Telas empilhadas continuam no DOM. As ilustrações são aria-hidden: o filtro olha só os ancestrais.
const live = locator => locator.and(locator.page().locator(':not([aria-hidden="true"] *)')).filter({ visible: true })
const art = (scope, name) => live(scope.getByTestId(`artwork-${name}`))
const shot = async (page, name) => {
  await page.waitForTimeout(500)
  await saveScreenshot(page, evidenceFile(plan, `ui-review/cat-artwork-${name}.png`))
}
const loaded = async locator => {
  const image = locator.first().locator('img')
  await image.waitFor({ state: 'attached', timeout: 15000 })
  return image.evaluate(async el => {
    if (!el.complete) await new Promise(resolve => { el.onload = resolve; el.onerror = resolve })
    return el.naturalWidth > 0
  })
}
const noOverflow = async (page, name) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(`${name}: sem rolagem lateral`, extra <= 0, `${extra} px`)
}
const box = locator => locator.first().boundingBox()
const overlap = (a, b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1
const inside = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 1
/** Retângulo do texto pintado, não o da caixa (que ocupa a linha toda). */
const textBox = locator => locator.first().evaluate(el => {
  const range = document.createRange()
  range.selectNodeContents(el)
  const { x, y, width, height } = range.getBoundingClientRect()
  return { x, y, width, height }
})
const VIEWPORTS = ['390', '320', 'desktop']

async function openAt(browser, label) {
  const page = await openPage(browser, { viewport: label === 'desktop' ? 'desktop' : 'mobile' })
  if (label === '320') await page.setViewportSize({ width: 320, height: 640 })
  return page
}

async function entryFlow(browser, label) {
  const page = await openAt(browser, label)
  await openRegistrationWelcome(page)
  const dog = live(page.getByTestId('auth-mascot'))
  const cat = live(page.getByTestId('auth-mascot-cat'))
  check(`boas-vindas ${label}: mascotes cão e gato carregados`, await loaded(dog) && await loaded(cat))
  const [d, c, band] = [await box(dog), await box(cat), await box(live(page.getByTestId('welcome-band')))]
  check(`boas-vindas ${label}: par alinhado e dentro da faixa`, Math.abs(d.y - c.y) <= 1 && Math.abs(d.height - c.height) <= 1 && !overlap(d, c) && inside(d, band) && inside(c, band), JSON.stringify({ d, c, band }))
  await noOverflow(page, `boas-vindas ${label}`)
  await shot(page, `boas-vindas-${label}`)
  await live(page.getByRole('button', { name: /tutor/i })).first().click()
  const title = live(page.getByRole('heading', { name: 'Criar minha conta' }))
  await title.waitFor()
  check(`cadastro ${label}: rostos de cão e gato carregados`, await loaded(art(page, 'welcome')) && await loaded(art(page, 'cat')))
  const subtitle = live(page.getByText('Cuidado para o seu pet, sem sair de casa.', { exact: true }))
  const faces = [await box(art(page, 'welcome')), await box(art(page, 'cat'))]
  const texts = [await textBox(title), await textBox(subtitle)]
  check(`cadastro ${label}: ilustração não cobre o texto`, faces.every(face => texts.every(text => !overlap(face, text))), JSON.stringify({ faces, texts }))
  await noOverflow(page, `cadastro ${label}`)
  await shot(page, `cadastro-${label}`)
  await page.context().close()
}

async function tutorFlow(browser, label) {
  const page = await openAt(browser, label)
  await loginTutor(page)
  const hero = live(page.getByRole('button', { name: 'Explorar profissionais', exact: true }))
  await hero.waitFor()
  check(`início ${label}: poodle e gato peludo carregados`, await loaded(art(hero, 'poodle')) && await loaded(art(hero, 'fluffy-cat')))
  const heroBox = await box(hero)
  const pets = [await box(art(hero, 'poodle')), await box(art(hero, 'fluffy-cat'))]
  const texts = [await textBox(hero.getByText(/^Banho e tosa no conforto de/)), await textBox(hero.getByText('Explorar', { exact: true }))]
  check(`início ${label}: ilustração dentro do destaque`, pets.every(pet => inside(pet, heroBox)), JSON.stringify({ heroBox, pets }))
  check(`início ${label}: ilustração não cobre o texto`, pets.every(pet => texts.every(text => !overlap(pet, text))), JSON.stringify({ pets, texts }))
  await noOverflow(page, `início ${label}`)
  await shot(page, `inicio-${label}`)

  // Tutor sem nenhum agendamento.
  await withBookings(page, () => [])
  await live(page.getByText('Nenhum agendamento ainda', { exact: true })).waitFor({ timeout: 15000 })
  check(`agendamentos ${label}: filhotes de cão e gato carregados`, await loaded(art(page, 'puppy')) && await loaded(art(page, 'kitten')))
  await noOverflow(page, `agendamentos ${label}`)
  await shot(page, `agendamentos-vazio-${label}`)
  await page.context().close()
}

/** Troca a lista de agendamentos e abre a aba. */
async function withBookings(page, replace) {
  await page.route('**/api/v1/bookings*', async route => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch()
    const json = await response.json()
    await route.fulfill({ response, json: { ...json, data: replace(json.data) } })
  })
  await page.reload()
  await page.getByText('Agendamentos', { exact: true }).filter({ visible: true }).first().click()
}

async function reviewFlow(browser, species, expected, absent) {
  const page = await openPage(browser)
  await loginTutor(page)
  await withBookings(page, rows => [{
    ...(rows[0] ?? {}),
    id: '10000000-0000-4000-8000-0000000000aa',
    pet_name: 'Mia',
    pet_species: species,
    scheduled_at: new Date(Date.now() - 4 * 864e5).toISOString(),
    booking_status: 'completed',
    service_name: 'Banho',
    provider_name: 'Groomer de Teste',
    review_id: null,
    has_review: false,
  }])
  await live(page.getByRole('button', { name: /^Avaliar/ })).first().click()
  await live(page.getByRole('textbox', { name: 'Sua avaliação', exact: true })).waitFor()
  check(`avaliação de ${species}: ilustração da espécie`, await loaded(art(page, expected)) && await art(page, absent).count() === 0)
  await shot(page, `avaliar-${species}`)
  await page.context().close()
}

async function profileFlow(browser) {
  const page = await openPage(browser)
  await loginTutor(page)
  await page.route('**/api/v1/providers/*/profile', async route => {
    const response = await route.fetch()
    const json = await response.json()
    await route.fulfill({ response, json: { ...json, data: { ...json.data, photo_id: null, photo_url: null } } })
  })
  await live(page.getByRole('button', { name: 'Explorar profissionais', exact: true })).click()
  await fillServiceAddress(page, 'Avenida Paulista, São Paulo')
  await live(page.getByRole('button', { name: 'Groomer de Teste, ver perfil', exact: true })).click()
  await art(page, 'fluffy-cat').first().waitFor({ timeout: 15000 })
  check('perfil sem foto: poodle e gato peludo carregados', await loaded(art(page, 'poodle')) && await loaded(art(page, 'fluffy-cat')))
  await noOverflow(page, 'perfil sem foto')
  await shot(page, 'perfil-sem-foto-390')
  await page.context().close()
}

async function fallbackFlow(browser) {
  const page = await openPage(browser)
  await page.route('**/*AS-20*', route => route.abort())
  await loginTutor(page)
  await art(page, 'fluffy-cat').locator('svg').first().waitFor({ timeout: 15000 })
  check('falha da imagem do gato mantém o destaque utilizável', await live(page.getByRole('button', { name: 'Explorar profissionais', exact: true })).isEnabled())
  await page.context().close()
}

let browser
try {
  browser = await launchBrowser()
  for (const label of VIEWPORTS) await entryFlow(browser, label)
  for (const label of VIEWPORTS) await tutorFlow(browser, label)
  await reviewFlow(browser, 'cat', 'kitten', 'puppy')
  await reviewFlow(browser, 'dog', 'puppy', 'kitten')
  await profileFlow(browser)
  await fallbackFlow(browser)
} catch (error) { run.fail(error) }
finally { await run.finish(browser) }
