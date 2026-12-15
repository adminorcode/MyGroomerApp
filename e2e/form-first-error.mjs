// 074 (AC-14): ao enviar um formulário com erro, o app leva ao primeiro erro.
// Campo de texto recebe foco; o que não recebe foco rola até o bloco e mostra um aviso que some.
import { evidenceFile, launchBrowser, loginTutor, openAccount, openPage, openRegistrationWelcome, saveScreenshot, startRun } from './harness.mjs'
import { attachPetPhoto } from './pet-form.mjs'

const plan = '074-android-apk-homolog'
const run = startRun({ command: 'node --import ./e2e/preload.mjs e2e/form-first-error.mjs', evidence: evidenceFile(plan, 'form-first-error.log') })
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `foco-erro/${name}.png`))
const shown = locator => locator.filter({ visible: true }).first()
const button = (page, name) => shown(page.getByRole('button', { name, exact: true }))
const field = (page, name) => shown(page.getByRole('textbox', { name, exact: true }))
const focusedLabel = page => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName)
const toast = page => page.getByTestId('mg-toast')

async function waitFocus(page, label) {
  await page.waitForFunction(name => document.activeElement?.getAttribute('aria-label') === name, label, { timeout: 5000 }).catch(() => {})
  return focusedLabel(page)
}

async function inViewport(locator) {
  return locator.evaluate(el => {
    const box = el.getBoundingClientRect()
    return box.bottom > 0 && box.top < window.innerHeight
  })
}

let browser
try {
  browser = await launchBrowser()

  // --- Cadastro de tutor ---
  const tutor = await openPage(browser)
  await openRegistrationWelcome(tutor)
  await button(tutor, 'Sou tutor').click()
  await button(tutor, 'Criar conta').waitFor({ timeout: 20000 })
  await button(tutor, 'Criar conta').click()
  let focused = await waitFocus(tutor, 'Nome completo')
  check(`AC-14 tutor: formulário vazio foca o primeiro campo (${focused})`, focused === 'Nome completo')
  check('AC-14 tutor: erro com foco não mostra aviso', await toast(tutor).count() === 0)

  await field(tutor, 'Nome completo').fill('Tutor Foco Erro')
  await field(tutor, 'E-mail').fill('foco.erro@email.com')
  await field(tutor, 'Telefone').fill('51991234567')
  await button(tutor, 'Criar conta').click()
  focused = await waitFocus(tutor, 'Senha')
  check(`AC-14 tutor: segue a ordem da tela até a senha (${focused})`, focused === 'Senha')

  await field(tutor, 'Senha').fill('Senha@123')
  await button(tutor, 'Criar conta').click()
  await toast(tutor).waitFor({ timeout: 5000 })
  const termsText = await toast(tutor).innerText()
  check(`AC-14 tutor: só os termos com erro mostram aviso (${termsText})`, termsText.includes('Aceite os termos'))
  const consent = shown(tutor.getByRole('checkbox'))
  await tutor.waitForTimeout(600)
  check('AC-14 tutor: rola até a caixa de consentimento', await inViewport(consent))
  const tutorToast = await toast(tutor).boundingBox()
  const consentBox = await consent.boundingBox()
  check('AC-14 tutor: aviso não cobre a caixa de consentimento', !!tutorToast && !!consentBox && (tutorToast.y + tutorToast.height <= consentBox.y || tutorToast.y >= consentBox.y + consentBox.height))
  await shot(tutor, 'tutor-termos-aviso')
  await toast(tutor).waitFor({ state: 'detached', timeout: 6000 })
  check('AC-14 tutor: o aviso some sozinho', await toast(tutor).count() === 0)
  await tutor.close()

  // --- Cadastro de profissional ---
  const pro = await openPage(browser)
  await openRegistrationWelcome(pro)
  await button(pro, 'Sou profissional').click()
  await field(pro, 'CPF / CNPJ').waitFor({ timeout: 20000 })
  await shown(pro.locator('[data-testid^="professional-type-"]')).click()
  await button(pro, 'Continuar').click()
  focused = await waitFocus(pro, 'Nome completo')
  check(`AC-14 profissional: foca o nome (${focused})`, focused === 'Nome completo')
  await field(pro, 'Nome completo').fill('Profissional Foco Erro')
  await field(pro, 'CPF / CNPJ').fill('85253588000')
  await button(pro, 'Continuar').click()
  focused = await waitFocus(pro, 'Telefone')
  check(`AC-14 profissional: segue para o telefone (${focused})`, focused === 'Telefone')
  await shot(pro, 'profissional-foco-telefone')
  await pro.close()

  // --- Cadastro de pet ---
  const pet = await openPage(browser)
  await loginTutor(pet)
  await openAccount(pet)
  await button(pet, 'Meus pets').click()
  await button(pet, 'Cadastrar pet').click()
  await pet.getByTestId('pet-form-save').filter({ visible: true }).waitFor({ timeout: 15000 })
  await pet.getByTestId('pet-form-save').filter({ visible: true }).click()
  await toast(pet).waitFor({ timeout: 5000 })
  const photoText = await toast(pet).innerText()
  check(`AC-14 pet: foto (sem foco) mostra aviso (${photoText})`, photoText.includes('foto'))
  await shot(pet, 'pet-foto-aviso')

  await attachPetPhoto(pet)
  await pet.getByTestId('pet-form-save').filter({ visible: true }).click()
  focused = await waitFocus(pet, 'Nome')
  check(`AC-14 pet: com a foto, foca o nome (${focused})`, focused === 'Nome')

  await field(pet, 'Nome').fill('Foco')
  await pet.getByTestId('pet-form-save').filter({ visible: true }).click()
  await pet.waitForFunction(() => document.querySelector('[data-testid="mg-toast"]')?.textContent?.length, null, { timeout: 5000 })
  const speciesText = await toast(pet).innerText()
  // O aviso repete a mensagem que aparece embaixo do grupo de opções.
  const speciesError = await pet.getByText(speciesText, { exact: true }).filter({ visible: true }).count()
  check(`AC-14 pet: espécie (sem foco) avisa com o texto do erro do grupo (${speciesText})`, speciesText === 'Informe a espécie' && speciesError >= 2)
  check('AC-14 pet: rola até o grupo da espécie', await inViewport(shown(pet.getByText('Espécie *', { exact: true }))))
  await pet.waitForTimeout(400)
  const box = await toast(pet).boundingBox()
  const saveBox = await pet.getByTestId('pet-form-save').filter({ visible: true }).boundingBox()
  check(`AC-14 aviso não cobre o botão Salvar (aviso y=${Math.round(box?.y ?? -1)})`, !!box && !!saveBox && box.y + box.height <= saveBox.y)
  await shot(pet, 'pet-especie-aviso')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
