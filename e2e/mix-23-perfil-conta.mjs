import { evidenceFile, launchBrowser, loginProfessional, loginTutor, openPage, saveScreenshot, startRun, openAccount } from './harness.mjs'
import { color } from './tokens.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '056-telas-tutor-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-23-perfil-conta.mjs',
  evidence: evidenceFile(plan, 'mix-23-perfil-conta.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/${name}.png`))

// Tokens resolvidos em rgb (R2, R3, R8, AC-02, AC-07, CMP-21).
// v1.1 (plano 056, quadro T-Profile): avatar em surface.band com inicial em action.link,
// papel em pílula neutra, ícones do menu em text.primary e "Sair" em action.link.
const BAND = color.surface.band
const LINK = color.action.link
const NEUTRAL_PILL = color.state.disabledSurface // pílula do papel
const TEXT = color.text.primary
const WHITE = color.text.inverse

// Telas empilhadas permanecem no DOM: usa o primeiro elemento visível.
async function firstVisible(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    if (await locator.nth(index).isVisible()) return locator.nth(index)
  }
  return locator.first()
}

// Fundo efetivo: primeiro ancestral (ou o próprio elemento) com fundo não transparente.
const backgroundOf = locator => locator.evaluate(el => {
  for (let node = el; node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor
    if (bg !== 'rgba(0, 0, 0, 0)') return bg
  }
  return 'rgba(0, 0, 0, 0)'
})
const colorOf = locator => locator.evaluate(el => getComputedStyle(el).color)
const borderColorOf = locator => locator.evaluate(el => getComputedStyle(el).borderTopColor)
const boxOf = locator => locator.evaluate(el => {
  const box = el.getBoundingClientRect()
  return { width: box.width, height: box.height }
})
// Traço do ícone (lucide): primeiro nó do SVG com traço definido.
const iconStroke = locator => locator.evaluate(el => {
  for (const node of [el, ...el.querySelectorAll('*')]) {
    const stroke = getComputedStyle(node).stroke
    if (stroke && stroke !== 'none') return stroke
  }
  return 'none'
})

let browser
try {
  browser = await launchBrowser()

  // --- Tutor (papel rosa, R8) ---
  const tutor = await openPage(browser)
  await loginTutor(tutor)
  check('D-NAV-03 tutor sem avatar "Abrir perfil" no topo', await tutor.getByRole('button', { name: 'Abrir perfil', exact: true }).count() === 0)
  await openAccount(tutor)
  await tutor.getByText('Gerencie sua conta', { exact: true }).waitFor({ timeout: 15000 })
  check('D-NAV-01 a aba Conta do tutor fica selecionada e abre a pilha de perfil', await tutor.getByRole('tab', { name: 'Conta', exact: true, selected: true }).count() === 1 && await tutor.getByRole('button', { name: 'Meus pets', exact: true }).filter({ visible: true }).count() === 1)

  const tutorAvatar = await firstVisible(tutor.getByLabel('Tutor de Teste', { exact: true }))
  check('v1.1 avatar do tutor em surface.band', await backgroundOf(tutorAvatar) === BAND, await backgroundOf(tutorAvatar))
  check('v1.1 inicial do avatar do tutor em action.link sobre surface.band', await colorOf(tutorAvatar.getByText('T', { exact: true })) === LINK)

  const tutorPill = await firstVisible(tutor.getByText('Tutor', { exact: true }))
  check('v1.1 etiqueta do papel Tutor em pílula neutra com texto primário', await backgroundOf(tutorPill) === NEUTRAL_PILL && await colorOf(tutorPill) === TEXT)

  const petsItem = await firstVisible(tutor.getByRole('button', { name: 'Meus pets', exact: true }))
  check('v1.1 ícone de Meus pets em text.primary', await iconStroke(petsItem.locator('svg').first()) === TEXT, await iconStroke(petsItem.locator('svg').first()))
  const addressItem = await firstVisible(tutor.getByRole('button', { name: 'Endereços', exact: true }))
  check('v1.1 ícone de Endereços em text.primary', await iconStroke(addressItem.locator('svg').first()) === TEXT)
  check('R2 Meus pets mantém título e descrição do papel tutor', await tutor.getByText('Cadastre e reutilize os pets nos agendamentos', { exact: true }).isVisible())

  const logoutTutor = await firstVisible(tutor.getByRole('button', { name: 'Sair', exact: true }))
  check('v1.1 Sair em action.link com ícone', await colorOf(logoutTutor.getByText('Sair', { exact: true })) === LINK && await logoutTutor.locator('svg').count() === 1)
  const logoutBox = await boxOf(logoutTutor)
  check('v1.1 Sair com alvo de 44 ou mais', logoutBox.height >= 44 && logoutBox.width >= 44, JSON.stringify(logoutBox))
  await shot(tutor, 'perfil-tutor')

  // --- Profissional (papel teal, R8) ---
  const professional = await openPage(browser)
  await loginProfessional(professional)
  check('D-NAV-03 profissional sem avatar "Abrir perfil" no topo', await professional.getByRole('button', { name: 'Abrir perfil', exact: true }).count() === 0)
  await openAccount(professional)
  await professional.getByText('Gerencie sua conta', { exact: true }).waitFor({ timeout: 15000 })
  check('D-NAV-02 a aba Conta do profissional fica selecionada e mostra Rendimentos no topo da lista', await professional.getByRole('tab', { name: 'Conta', exact: true, selected: true }).count() === 1 && await professional.getByTestId('profile-earnings-row').filter({ visible: true }).count() === 1)

  const proAvatar = await firstVisible(professional.getByLabel('Groomer de Teste', { exact: true }))
  check('v1.1 avatar do profissional em surface.band', await backgroundOf(proAvatar) === BAND, await backgroundOf(proAvatar))
  check('v1.1 inicial do avatar do profissional em action.link', await colorOf(proAvatar.getByText('G', { exact: true })) === LINK)

  const proPill = await firstVisible(professional.getByText('Profissional', { exact: true }))
  check('v1.1 etiqueta do papel Profissional em pílula neutra com texto primário', await backgroundOf(proPill) === NEUTRAL_PILL && await colorOf(proPill) === TEXT)

  const publicItem = await firstVisible(professional.getByRole('button', { name: 'Perfil público', exact: true }))
  check('v1.1 ícone de Perfil público em text.primary', await iconStroke(publicItem.locator('svg').first()) === TEXT, await iconStroke(publicItem.locator('svg').first()))
  const petsForProfessional = professional.getByRole('button', { name: 'Meus pets', exact: true })
  let visiblePets = 0
  for (let index = 0; index < await petsForProfessional.count(); index += 1) {
    if (await petsForProfessional.nth(index).isVisible()) visiblePets += 1
  }
  check('AC-13 papel profissional não mostra Meus pets', visiblePets === 0, `${visiblePets} visível(is)`)
  await shot(professional, 'perfil-profissional')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
