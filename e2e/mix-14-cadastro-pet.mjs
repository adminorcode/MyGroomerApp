import { evidenceFile, gateRoute, launchBrowser, loginTutor, openPage, saveScreenshot, startRun } from './harness.mjs'
import { attachPetPhoto, fillPetWeight } from './pet-form.mjs'

// Plano 054: formulário do pet com vacinação obrigatória e cuidados em itens (v1.1).
const plan = '054-saude-cuidados-pet'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-14-cadastro-pet.mjs',
  evidence: evidenceFile(plan, 'mix-14-cadastro-pet.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))

const ACTION = 'rgb(196, 45, 111)' // action.primary #C42D6F
const TEXT = 'rgb(73, 47, 53)' // text.primary #492F35 (seleção D-04)
const ERROR = 'rgb(140, 58, 34)' // feedback.error
const WHITE = 'rgb(255, 255, 255)'
const JOSEFINO = 'Josefino'
const CARE = [
  ['allergy', 'Alergia'],
  ['dryer_stress', 'Medo ou estresse com secador'],
  ['stranger_agitation', 'Fica agitado com estranhos'],
  ['medication', 'Toma remédio'],
  ['senior_special_care', 'Idoso ou precisa de cuidado especial'],
  ['other', 'Outros'],
]

async function styleOf(locator) {
  return locator.evaluate(el => {
    const cs = getComputedStyle(el)
    return {
      background: cs.backgroundColor,
      color: cs.color,
      border: cs.borderTopColor,
      borderWidth: cs.borderTopWidth,
      weight: cs.fontWeight,
      family: cs.fontFamily,
      checked: el.getAttribute('aria-checked'),
    }
  })
}

async function openPets(page) {
  await page.getByRole('button', { name: 'Abrir perfil' }).click()
  await page.getByRole('button', { name: 'Meus pets', exact: true }).click()
  await page.getByRole('button', { name: 'Cadastrar pet', exact: true }).first().waitFor({ timeout: 15000 })
}

async function openNewPet(page) {
  await page.getByRole('button', { name: 'Cadastrar pet', exact: true }).click()
  await page.getByText('A foto é obrigatória. Selecione um JPG ou PNG.').waitFor({ timeout: 15000 })
}

const vaccination = page => page.getByRole('radiogroup', { name: 'Vacinação em dia' })
const careBox = (page, label) => page.getByRole('checkbox', { name: label, exact: true })
const save = page => page.getByTestId('pet-form-save')
const saveBox = page => page.getByTestId('pet-form-save-box')

async function openCare(page) {
  const toggle = page.getByTestId('pet-care-toggle')
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
  await page.getByTestId('pet-care-fields').waitFor({ timeout: 10000 })
}

async function fillBasics(page, name) {
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill(name)
  await page.getByRole('radio', { name: 'Cão', exact: true }).click()
  await careBox(page, 'Sem raça definida (SRD)').click()
  await page.getByRole('radio', { name: 'Médio', exact: true }).click()
  await page.getByRole('textbox', { name: 'Idade (anos)', exact: true }).fill('3')
  await fillPetWeight(page, '8,5')
  await attachPetPhoto(page)
}

let browser
try {
  browser = await launchBrowser()
  const gate = { fail: false, delayMs: 0 }
  const petGate = { fail: false, delayMs: 0 }
  const page = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(page, '**/api/v1/pets', gate)
  await gateRoute(page, '**/api/v1/pets/*', petGate)
  const posts = []
  page.on('request', request => {
    if (request.method() === 'POST' && /\/api\/v1\/pets$/.test(request.url())) posts.push(request.postDataJSON())
  })
  await loginTutor(page)
  await openPets(page)

  // --- Formulário vazio (canvas "Cadastro do pet") ---
  await openNewPet(page)
  const vaccineOptions = vaccination(page).getByRole('radio')
  check('AC-05 vacinação com Sim, Não e Não sei', (await vaccineOptions.allTextContents()).join('|') === 'Sim|Não|Não sei')
  const vaccineStates = await vaccineOptions.evaluateAll(list => list.map(el => el.getAttribute('aria-checked')))
  check('AC-05 vacinação sem opção marcada por padrão', vaccineStates.every(state => state === 'false'), JSON.stringify(vaccineStates))
  check('AC-06 Outros cuidados fechado por padrão', await page.getByTestId('pet-care-toggle').getAttribute('aria-expanded') === 'false')
  check('AC-07 SRD logo abaixo da raça', await careBox(page, 'Sem raça definida (SRD)').isVisible())
  const cta = await styleOf(saveBox(page))
  check('AC-ui CTA do rodapé em action.primary', cta.background === ACTION, cta.background)
  check('AC-ui rótulo do CTA fora do agendamento é Salvar', (await save(page).innerText()).trim() === 'Salvar')
  const sizeIcons = []
  for (const name of ['Pequeno', 'Médio', 'Grande']) sizeIcons.push(await page.getByRole('radio', { name, exact: true }).locator('svg').first().getAttribute('width'))
  check('AC-ui ícone do porte cresce com o tamanho (16, 22, 28)', sizeIcons.join(',') === '16,22,28', sizeIcons.join(','))
  const labelTops = []
  for (const name of ['Pequeno', 'Médio', 'Grande']) labelTops.push(Math.round((await page.getByRole('radio', { name, exact: true }).getByText(name, { exact: true }).boundingBox()).y))
  check('AC-ui rótulos do porte alinhados', Math.max(...labelTops) - Math.min(...labelTops) <= 1, labelTops.join(','))
  await shot(page, 'pet-form-vazio-390')

  // --- AC-05: salvar sem vacinação mostra o erro junto do campo e nada é enviado ---
  await fillBasics(page, `Mix Pet ${Date.now()}`)
  const before = posts.length
  await save(page).click()
  const vaccineError = page.getByTestId('pet-vaccination').getByText('Informe a vacinação', { exact: true })
  await vaccineError.waitFor({ timeout: 10000 })
  await page.waitForTimeout(400)
  check('FE-01 erro "Informe a vacinação" junto do grupo', await vaccineError.isVisible())
  check('FE-01 nenhuma requisição sem vacinação', posts.length === before, `${posts.length - before} POST`)
  check('FE-01 erro com a cor de erro', (await styleOf(vaccineError)).color === ERROR)
  const inView = await vaccination(page).evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight })
  check('FE-01 rolagem leva ao grupo da vacinação', inView)
  await shot(page, 'pet-form-erro-vacinacao-390')

  await vaccination(page).getByRole('radio', { name: 'Sim', exact: true }).click()
  const yes = await styleOf(vaccination(page).getByRole('radio', { name: 'Sim', exact: true }))
  check('AC-ui vacinação marcada pela D-04 (branco, borda 2 px texto)', yes.background === WHITE && yes.border === TEXT && yes.borderWidth === '2px' && yes.checked === 'true', JSON.stringify(yes))
  check('AC-05 erro some ao responder', !(await vaccineError.isVisible().catch(() => false)))

  // --- AC-07: SRD preenche e desabilita a raça ---
  const breed = page.getByRole('textbox', { name: 'Raça', exact: true })
  check('FE-05 SRD preenche a raça', await breed.inputValue() === 'SRD')
  check('FE-05 SRD desabilita a raça', await breed.isDisabled())
  await breed.scrollIntoViewIfNeeded()
  await shot(page, 'pet-form-srd-390')
  await careBox(page, 'Sem raça definida (SRD)').click()
  check('AC-07 desmarcar SRD devolve o campo vazio e editável', await breed.inputValue() === '' && await breed.isEnabled())
  await breed.fill('Vira-lata caramelo')
  await careBox(page, 'Sem raça definida (SRD)').click()
  check('AC-07 marcar de novo volta a "SRD"', await breed.inputValue() === 'SRD')

  // --- AC-mascara: peso com a máscara do 034 ---
  await fillPetWeight(page, 'abc')
  check('AC-mascara peso recusa texto', await page.getByRole('textbox', { name: 'Peso (kg)', exact: true }).inputValue() === '')
  await fillPetWeight(page, '8.555')
  check('AC-mascara peso com vírgula e até duas casas', await page.getByRole('textbox', { name: 'Peso (kg)', exact: true }).inputValue() === '8,55')
  await fillPetWeight(page, '8,5')

  // --- AC-06: cada caixa revela o campo dela ---
  await openCare(page)
  for (const [kind, label] of CARE) {
    await careBox(page, label).click()
    const reveal = page.getByTestId(`pet-care-${kind}-reveal`)
    check(`AC-06 "${label}" revela o campo`, await reveal.isVisible())
  }
  check('AC-06 "Outros" revela área de texto', await page.getByTestId('pet-care-other-reveal').locator('textarea').count() === 1)
  await careBox(page, 'Nada a informar').click()
  const marked = await Promise.all(CARE.map(([, label]) => careBox(page, label).getAttribute('aria-checked')))
  check('FE-04 "Nada a informar" desmarca as demais', marked.every(state => state === 'false'), JSON.stringify(marked))
  check('FE-04 "Nada a informar" esconde os campos', await page.locator('[data-testid$="-reveal"]').count() === 0)
  await careBox(page, 'Alergia').click()
  check('AC-06 marcar outra caixa desmarca "Nada a informar"', await careBox(page, 'Nada a informar').getAttribute('aria-checked') === 'false')

  // --- AC-06: detalhe obrigatório vazio mostra erro junto do campo ---
  const beforeAllergy = posts.length
  await save(page).click()
  const allergyError = page.getByTestId('pet-care-allergy-reveal').getByText('Informe qual alergia', { exact: true })
  await allergyError.waitFor({ timeout: 10000 })
  check('FE-02 alergia sem detalhe mostra erro junto do campo', await allergyError.isVisible())
  check('FE-02 nenhuma requisição com detalhe faltando', posts.length === beforeAllergy)
  await careBox(page, 'Medo ou estresse com secador').click()
  await careBox(page, 'Outros').click()
  await page.getByTestId('pet-care-allergy-reveal').scrollIntoViewIfNeeded()
  await shot(page, 'pet-form-saude-aberta-erros-390')

  // --- FE-03: salva com Alergia, Secador e Outros, na ordem dos tipos ---
  await page.getByRole('textbox', { name: 'Qual alergia?', exact: true }).fill('Shampoo com perfume')
  await page.getByRole('textbox', { name: 'Como lidar?', exact: true }).fill('Soprador no mínimo, longe do rosto')
  await page.getByRole('textbox', { name: 'O que mais o profissional precisa saber?', exact: true }).fill('Não gosta que mexam nas orelhas')
  await page.getByTestId('pet-care-allergy').scrollIntoViewIfNeeded()
  await shot(page, 'pet-form-saude-aberta-390')
  gate.delayMs = 1200
  const created = page.waitForResponse(response => response.request().method() === 'POST' && /\/api\/v1\/pets$/.test(response.url()))
  await save(page).click()
  const busy = await page.getByRole('button', { name: 'Salvar', exact: true, disabled: true }).waitFor({ timeout: 6000 }).then(() => true).catch(() => false)
  check('AC-ui salvar mostra carregamento e bloqueia o CTA', busy)
  const response = await (await created).json()
  gate.delayMs = 0
  const sent = posts.at(-1)
  check('FE-03 POST envia vaccination_status e care', sent?.vaccination_status === 'up_to_date' && sent?.care?.nothing_to_report === false, JSON.stringify(sent?.care))
  check('FE-03 POST não envia campos antigos', !('notes' in (sent ?? {})) && !('allergies' in (sent ?? {})) && !('vaccination_up_to_date' in (sent ?? {})))
  const kinds = response?.data?.care?.items?.map(item => item.kind).join(',')
  check('FE-03 resposta devolve três itens na ordem', kinds === 'allergy,dryer_stress,other', kinds)
  check('FE-03 raça gravada como SRD', response?.data?.breed === 'SRD')
  await page.getByRole('button', { name: 'Cadastrar pet', exact: true }).first().waitFor({ timeout: 15000 })

  // --- FE-04: cria com "Nada a informar" ---
  await openNewPet(page)
  await fillBasics(page, `Mix Nada ${Date.now()}`)
  await vaccination(page).getByRole('radio', { name: 'Não sei', exact: true }).click()
  await openCare(page)
  await careBox(page, 'Nada a informar').click()
  const createdNothing = page.waitForResponse(response => response.request().method() === 'POST' && /\/api\/v1\/pets$/.test(response.url()))
  await save(page).click()
  const nothingResponse = await (await createdNothing).json()
  check('FE-04 salva com nothing_to_report', posts.at(-1)?.care?.nothing_to_report === true && posts.at(-1)?.care?.items?.length === 0 && nothingResponse?.data?.care?.nothing_to_report === true)
  check('AC-05 "Não sei" gravado como unknown', nothingResponse?.data?.vaccination_status === 'unknown')
  await page.getByRole('button', { name: 'Cadastrar pet', exact: true }).first().waitFor({ timeout: 15000 })

  // --- FE-06 / AC-08: edição do pet migrado do seed ---
  petGate.delayMs = 1200
  await page.getByRole('button', { name: `Editar ${JOSEFINO}`, exact: true }).click()
  await page.getByLabel('Carregando pet', { exact: true }).waitFor({ timeout: 15000 })
  check('AC-ui carregando pet mostra indicador com rótulo', await page.getByLabel('Carregando pet', { exact: true }).isVisible())
  petGate.delayMs = 0
  await page.getByRole('textbox', { name: 'Nome', exact: true }).waitFor({ timeout: 15000 })
  check('FE-06 edição preserva o nome', await page.getByRole('textbox', { name: 'Nome', exact: true }).inputValue() === JOSEFINO)
  check('AC-ui edição mostra a foto atual', await page.getByLabel('Foto atual', { exact: true }).waitFor({ timeout: 15000 }).then(() => true).catch(() => false))
  await page.waitForTimeout(500)
  const migratedVaccine = await vaccination(page).getByRole('radio').evaluateAll(list => list.map(el => el.getAttribute('aria-checked')))
  check('FE-06 vacinação do pet migrado aparece sem resposta', migratedVaccine.every(state => state === 'false'), JSON.stringify(migratedVaccine))
  check('FE-06 Outros cuidados abre com os itens', await page.getByTestId('pet-care-toggle').getAttribute('aria-expanded') === 'true')
  const migrated = Object.fromEntries(await Promise.all(CARE.map(async ([kind, label]) => [kind, await careBox(page, label).getAttribute('aria-checked')])))
  check('FE-06 itens migrados marcados (alergia, remédio, outros)', migrated.allergy === 'true' && migrated.medication === 'true' && migrated.other === 'true' && migrated.dryer_stress === 'false', JSON.stringify(migrated))
  const otherText = await page.getByRole('textbox', { name: 'O que mais o profissional precisa saber?', exact: true }).inputValue()
  check('FE-06 "Outros" traz os textos antigos rotulados', /Comportamento:|Observações:|Condições de saúde:/.test(otherText), otherText.slice(0, 80))
  check('AC-ui rótulo do CTA na edição é Salvar', (await save(page).innerText()).trim() === 'Salvar')
  await shot(page, 'pet-form-edicao-migrado-390')
  await page.getByTestId('pet-care-allergy').scrollIntoViewIfNeeded()
  await shot(page, 'pet-form-edicao-migrado-cuidados-390')
  const beforeEdit = posts.length
  await save(page).click()
  await page.getByTestId('pet-vaccination').getByText('Informe a vacinação', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-08 pet migrado exige a vacinação ao salvar', posts.length === beforeEdit)
  await page.getByRole('button', { name: 'Voltar', exact: true }).first().click()

  // --- Erro ao abrir o pet ---
  const broken = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(broken, '**/api/v1/pets/*', { fail: true, delayMs: 0 })
  await loginTutor(broken)
  await openPets(broken)
  await broken.getByRole('button', { name: `Editar ${JOSEFINO}`, exact: true }).click()
  await broken.getByText('Não foi possível carregar este pet.').waitFor({ timeout: 20000 })
  check('AC-ui erro ao abrir o pet mantém voltar', await broken.getByRole('button', { name: 'Voltar', exact: true }).first().isEnabled())
  check('AC-ui erro ao abrir pet oferece Tentar novamente', await broken.getByRole('button', { name: 'Tentar novamente', exact: true }).first().isVisible())
  await shot(broken, 'pet-form-erro-carregar-390')
  await broken.context().close()

  // --- Desktop 1440 ---
  const wide = await openPage(browser, { viewport: 'desktop' })
  await loginTutor(wide)
  await openPets(wide)
  await openNewPet(wide)
  await wide.mouse.move(5, 300)
  check('AC-ui CTA em desktop é action.primary', (await styleOf(saveBox(wide))).background === ACTION)
  await shot(wide, 'pet-form-vazio-1440')
  await wide.getByRole('textbox', { name: 'Nome', exact: true }).fill('Desktop')
  await careBox(wide, 'Sem raça definida (SRD)').click()
  await wide.getByRole('textbox', { name: 'Raça', exact: true }).scrollIntoViewIfNeeded()
  await shot(wide, 'pet-form-srd-1440')
  await openCare(wide)
  await careBox(wide, 'Alergia').click()
  await careBox(wide, 'Outros').click()
  await save(wide).click()
  await wide.getByTestId('pet-care-allergy-reveal').getByText('Informe qual alergia', { exact: true }).waitFor({ timeout: 10000 })
  await wide.getByTestId('pet-vaccination').scrollIntoViewIfNeeded()
  await shot(wide, 'pet-form-saude-aberta-erros-1440')
  const overlap = await wide.evaluate(() => {
    const footer = document.querySelector('[data-testid="pet-form-save"]')?.getBoundingClientRect()
    return footer ? footer.bottom <= window.innerHeight && footer.top > 0 : false
  })
  check('FE-09 rodapé fixo visível no desktop', overlap)
  await wide.getByRole('button', { name: 'Voltar', exact: true }).first().click()
  await wide.getByRole('button', { name: `Editar ${JOSEFINO}`, exact: true }).click()
  await wide.getByRole('textbox', { name: 'Nome', exact: true }).waitFor({ timeout: 15000 })
  await wide.getByLabel('Foto atual', { exact: true }).waitFor({ timeout: 15000 }).catch(() => {})
  await wide.waitForTimeout(500)
  await shot(wide, 'pet-form-edicao-migrado-1440')
  await wide.getByTestId('pet-care-allergy').scrollIntoViewIfNeeded()
  await shot(wide, 'pet-form-edicao-migrado-cuidados-1440')
  await wide.context().close()
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
