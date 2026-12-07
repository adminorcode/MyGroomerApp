import { evidenceFile, fillServiceAddress, launchBrowser, loginProfessional, loginTutor, openPage, saveScreenshot, startRun, openAccount } from './harness.mjs'
import { navigateRegistered } from './visual-helpers.mjs'

const plan = '031-fluxo-profissional'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/profissional-fluxo.mjs',
  evidence: evidenceFile(plan, 'profissional-fluxo.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/a-${name}.png`))

async function openServices(page) {
  const tab = page.getByRole('tab', { name: 'Serviços', exact: true })
  await tab.waitFor({ timeout: 20000 })
  await tab.click()
}

function heading(page, name) {
  return page.getByRole('heading', { name, exact: true }).or(page.getByText(name, { exact: true })).filter({ visible: true }).first()
}

async function disabled(locator) {
  return locator.evaluate(element => element.getAttribute('aria-disabled') === 'true' || element.hasAttribute('disabled'))
}

let browser
try {
  browser = await launchBrowser()
  const professional = await openPage(browser, { viewport: 'mobile' })
  await loginProfessional(professional)
  check('AC-01 a agenda do profissional não usa o termo groomer', await professional.getByRole('heading', { name: 'Agenda do profissional', exact: true }).isVisible())
  await shot(professional, 'agenda-profissional')

  await openServices(professional)
  // v1.1 (057b, canvas G-ServiceMenu): com local e rotina prontos, a aba Serviços edita o cardápio
  // ("Salvar") e não abre mais o assistente. O assistente segue registrado na pilha de Serviços.
  await professional.getByRole('button', { name: 'Salvar', exact: true }).filter({ visible: true }).waitFor({ timeout: 20000 })
  check('AC-02 a aba Serviços pronta salva o cardápio sem passo anterior', await professional.getByRole('button', { name: 'Voltar ao passo anterior', exact: true }).count() === 0)
  await navigateRegistered(professional, 'ServiceLocation')
  await heading(professional, 'Onde você atende').waitFor({ timeout: 20000 })
  const continueLocation = professional.getByRole('button', { name: 'Continuar', exact: true }).filter({ visible: true })
  await continueLocation.waitFor({ timeout: 20000 })
  const started = Date.now()
  while (Date.now() - started < 25000) {
    if (!(await disabled(continueLocation))) break
    await professional.waitForTimeout(200)
  }
  check('AC-02 o local não oferece o atalho Disponibilidade semanal', await professional.getByRole('button', { name: 'Disponibilidade semanal', exact: true }).count() === 0)
  await continueLocation.click()
  await heading(professional, 'Seus horários').waitFor({ timeout: 20000 })
  check('AC-02 Continuar no local abre a disponibilidade', await heading(professional, 'Seus horários').isVisible())

  // Rotina inválida: sem tempo entre atendimentos, o passo não avança.
  const weekly = professional.getByTestId('weekly-footer').getByRole('button', { name: 'Continuar', exact: true })
  const gapSelected = await professional.getByRole('radio', { name: /minutos, selecionado$/ }).count()
  if (gapSelected) await professional.getByRole('radio', { name: /minutos, selecionado$/ }).first().click()
  const gapStillSelected = await professional.getByRole('radio', { name: /minutos, selecionado$/ }).count()
  if (!gapStillSelected) {
    await weekly.click()
    await professional.getByText('Escolha de 15 em 15 minutos, até 2 horas.', { exact: true }).waitFor({ timeout: 10000 })
    check('AC-03 rotina inválida permanece na disponibilidade', await heading(professional, 'Tudo pronto?').count() === 0)
  } else {
    check('AC-03 rotina inválida permanece na disponibilidade', false, 'o tempo entre atendimentos não pode ser limpo pela tela')
  }

  const monday = professional.getByRole('button', { name: 'segunda-feira, desligado' })
  if (await monday.count()) await monday.click()
  await professional.getByRole('radio', { name: '30 minutos', exact: true }).click()
  await weekly.click()
  await heading(professional, 'Tudo pronto?').waitFor({ timeout: 20000 })
  check('AC-03 Continuar na disponibilidade abre a revisão', await heading(professional, 'Tudo pronto?').isVisible())
  check('AC-03 a revisão mostra o horário salvo', await professional.getByText(/^Seg\. \d{2}:\d{2}–\d{2}:\d{2}/).count() >= 1
    && await professional.getByText('30 min entre atendimentos', { exact: true }).isVisible())
  await shot(professional, 'revisao')
  await professional.getByRole('button', { name: 'Enviar para validação', exact: true }).click()
  await professional.getByText('Cadastro enviado!', { exact: true }).waitFor({ timeout: 20000 })
  await professional.getByRole('button', { name: 'Ir para a agenda', exact: true }).click()
  await professional.getByRole('heading', { name: 'Agenda do profissional', exact: true }).waitFor({ timeout: 20000 })
  check('AC-04 Ir para a agenda abre a agenda', true)
  await professional.context().close()

  const tutor = await openPage(browser, { viewport: 'mobile' })
  await loginTutor(tutor)
  await tutor.getByRole('tab', { name: 'Conta', exact: true }).first().waitFor({ timeout: 20000 })
  await openAccount(tutor)
  await tutor.getByRole('button', { name: 'Meus pets', exact: true }).waitFor({ timeout: 20000 })
  check('AC-05 o perfil do tutor não oferece Quero ser groomer', await tutor.getByRole('button', { name: 'Quero ser groomer', exact: true }).count() === 0)
  await shot(tutor, 'perfil-tutor')
  // A busca só mostra o segmentado Profissionais | Serviços com resultados: o helper grava um endereço
  // padrão para o tutor, volta ao Início e abre a busca.
  await fillServiceAddress(tutor, 'Avenida Paulista, São Paulo')
  await tutor.getByRole('tab', { name: 'Profissionais', exact: true }).waitFor({ timeout: 20000 })
  check('AC-06 a busca nomeia a aba como Profissionais', await tutor.getByRole('tab', { name: 'Groomers', exact: true }).count() === 0)
  await shot(tutor, 'busca-profissionais')
  await tutor.context().close()
} finally {
  await browser?.close().catch(() => {})
  await run.finish()
}
