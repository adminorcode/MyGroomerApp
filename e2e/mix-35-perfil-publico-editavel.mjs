import { evidenceFile, gateRoute, launchBrowser, loginProfessional, openPage, saveScreenshot, startRun } from './harness.mjs'

const plan = process.env.E2E_EVIDENCE_PLAN || '057-telas-profissional-v11'
const run = startRun({
  command: 'node --import ./e2e/preload.mjs e2e/mix-35-perfil-publico-editavel.mjs',
  evidence: evidenceFile(plan, 'mix-35-perfil-publico-editavel.log'),
})
const { check } = run
const shot = (page, name) => saveScreenshot(page, evidenceFile(plan, `ui-review/b-mix35-${name}.png`))

// Plano 057 (v1.1): tokens em vigor.
const CTA_PINK = 'rgb(196, 45, 111)' // action.primary
const LINK = 'rgb(176, 18, 86)' // action.link (contorno da ação secundária)
const SUPPORT_STRONG = 'rgb(0, 98, 95)' // support.strong (preço)
const BAND = 'rgb(251, 241, 236)' // surface.band (bloco do cabeçalho)
const TEXT_PRIMARY = 'rgb(73, 47, 53)' // text.primary
const WHITE = 'rgb(255, 255, 255)'

// Telas empilhadas permanecem no DOM: só conta o elemento visível.
async function visibleOf(locator) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    const item = locator.nth(index)
    if (await item.isVisible()) return item
  }
  return null
}

async function styleOf(locator, label) {
  return locator.getByText(label, { exact: true }).evaluate(el => ({
    color: getComputedStyle(el).color,
    fontSize: getComputedStyle(el).fontSize,
    fontWeight: getComputedStyle(el).fontWeight,
  }))
}

// Botões têm uma área tocável transparente por fora (D-03): mede a caixa visível.
async function boxOf(control) {
  return control.evaluate(el => {
    const nodes = [el, ...el.querySelectorAll('*')]
    const visual = nodes.find(node => {
      const cs = getComputedStyle(node)
      return cs.borderTopWidth !== '0px' || cs.backgroundColor !== 'rgba(0, 0, 0, 0)'
    }) ?? el
    const cs = getComputedStyle(visual)
    return { background: cs.backgroundColor, border: cs.borderTopColor, borderWidth: cs.borderTopWidth, radius: cs.borderTopLeftRadius, height: `${Math.round(visual.getBoundingClientRect().height)}px` }
  })
}

// Cartão do MGCard: primeiro ancestral com borda de 1 pt a partir do texto informado.
async function cardOf(locator) {
  return locator.evaluate(el => {
    let node = el
    while (node) {
      const cs = getComputedStyle(node)
      if (cs.borderTopWidth === '1px') return { background: cs.backgroundColor, radius: cs.borderTopLeftRadius, borderWidth: cs.borderTopWidth }
      node = node.parentElement
    }
    return null
  })
}


let browser
try {
  browser = await launchBrowser()
  const gate = { fail: false, delayMs: 0 }
  const page = await openPage(browser, { viewport: 'mobile' })
  await gateRoute(page, '**/api/v1/providers/me/public-profile', gate)
  await loginProfessional(page)
  await page.getByRole('button', { name: 'Abrir perfil' }).click()

  // --- Erro (tela 35) ---
  gate.fail = true
  await page.getByRole('button', { name: 'Perfil público', exact: true }).click()
  await page.getByText('Não foi possível conectar. Verifique sua internet e tente novamente.').waitFor({ timeout: 20000 })
  const retry = page.getByRole('button', { name: 'Tentar novamente', exact: true })
  check('AC-08 erro do perfil mantém título, texto e ação Tentar novamente', await page.getByText('Algo deu errado', { exact: true }).isVisible() && await retry.isEnabled())
  await shot(page, 'perfil-erro')

  // --- Carregando (tela 35) ---
  gate.fail = false
  gate.delayMs = 2500
  await retry.click()
  await page.getByLabel('Carregando perfil', { exact: true }).waitFor({ timeout: 10000 })
  check('AC-08 carregando mostra indicador e texto', await page.getByText('Carregando perfil', { exact: true }).isVisible())
  await shot(page, 'perfil-carregando')
  gate.delayMs = 0
  await page.getByText('Descrição', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 })

  // --- Cabeçalho em bloco surface.band (canvas G-PublicProfile) ---
  const header = page.getByLabel('Profissional Groomer de Teste', { exact: true })
  await header.waitFor()
  const inBand = await header.evaluate((el, band) => {
    let node = el
    for (let depth = 0; depth < 4 && node; depth += 1) {
      if (getComputedStyle(node).backgroundColor === band) return true
      node = node.parentElement
    }
    return false
  }, BAND)
  check('057 AC-ui cabeçalho do perfil em bloco surface.band', inBand)
  const name = await visibleOf(page.getByText('Groomer de Teste', { exact: true }))
  check('057 AC-ui nome do profissional em text.primary', name !== null && (await name.evaluate(el => getComputedStyle(el).color)) === TEXT_PRIMARY)

  // --- Ações lado a lado: "Trocar foto" (contorno) e "Ver como tutor" (primária) ---
  const editProfile = page.getByRole('button', { name: 'Editar foto', exact: true })
  const editBox = await boxOf(editProfile)
  check('057 AC-ui Trocar foto é ação secundária com contorno action.link', editBox.background === WHITE && editBox.border === LINK, JSON.stringify(editBox))
  const preview = page.getByRole('button', { name: 'Visualizar como tutor', exact: true })
  const previewBox = await boxOf(preview)
  const previewText = await styleOf(preview, 'Ver como tutor')
  check('057 AC-ui Ver como tutor é action.primary com texto branco', previewBox.background === CTA_PINK && previewText.color === WHITE, `${previewBox.background} ${previewText.color}`)
  const [editRect, previewRect] = [await editProfile.boundingBox(), await preview.boundingBox()]
  check('057 AC-ui ações do cabeçalho lado a lado em 390', Boolean(editRect && previewRect && Math.abs(editRect.y - previewRect.y) < 2 && editRect.height < 60), JSON.stringify({ editRect, previewRect }))
  await shot(page, 'perfil-cabecalho')

  // --- Cartões de seção: branco, borda 1 px border.subtle, raio lg (12) ---
  for (const title of ['Descrição', 'Área de atendimento', 'Serviços e preços', 'Horários de atendimento']) {
    const card = await cardOf(page.getByText(title, { exact: true }).filter({ visible: true }).first())
    check(`057 AC-ui cartão "${title}" em branco com borda 1 px e raio 12`, card?.background === WHITE && card?.radius === '12px' && card?.borderWidth === '1px', JSON.stringify(card))
  }
  const editDescription = page.getByRole('button', { name: 'Editar descrição', exact: true })
  const editDescriptionText = await styleOf(editDescription, 'Editar')
  check('057 AC-ui Editar da seção é link (action.link)', editDescriptionText.color === LINK, JSON.stringify(editDescriptionText))

  // --- Preço do serviço em support.strong sobre branco ---
  const price = await visibleOf(page.getByText(/^A partir de R\$/))
  const priceStyle = price ? await price.evaluate(el => {
    let node = el.parentElement
    while (node && getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.parentElement
    return { color: getComputedStyle(el).color, parentBg: node ? getComputedStyle(node).backgroundColor : null }
  }) : null
  check('057 AC-ui preço do serviço em support.strong sobre branco', priceStyle?.color === SUPPORT_STRONG && priceStyle?.parentBg === WHITE, JSON.stringify(priceStyle))

  // --- Painel de foto: cartão branco (abre e fecha pelo mesmo botão) ---
  await editProfile.click()
  const photoHint = page.getByText('A foto redonda aparece no cabeçalho do perfil público. JPG ou PNG, até 10 MB.', { exact: true })
  await photoHint.waitFor()
  const photoCard = await cardOf(photoHint)
  check('057 AC-ui painel de foto em cartão branco de raio 12', photoCard?.background === WHITE && photoCard?.radius === '12px', JSON.stringify(photoCard))
  const chooseBox = await boxOf(page.getByRole('button', { name: 'Escolher foto', exact: true }))
  check('057 AC-ui Escolher foto é ação secundária com contorno action.link', chooseBox.background === WHITE && chooseBox.border === LINK, JSON.stringify(chooseBox))
  await shot(page, 'perfil-painel-foto')
  await editProfile.click()
  await photoHint.waitFor({ state: 'detached', timeout: 5000 })
  check('AC-13 painel de foto fecha sem salvar', await photoHint.count() === 0)

  // --- Descrição: abre o editor e cancela, sem salvar ---
  await page.getByRole('button', { name: 'Editar descrição', exact: true }).click()
  const field = page.getByRole('textbox', { name: 'Sua descrição', exact: true })
  await field.waitFor()
  const save = await boxOf(page.getByRole('button', { name: 'Salvar', exact: true }))
  check('057 AC-ui Salvar da descrição é action.primary', save.background === CTA_PINK, JSON.stringify(save))
  await shot(page, 'perfil-editar-descricao')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await field.waitFor({ state: 'detached', timeout: 5000 })
  check('AC-13 descrição cancelada volta ao texto sem salvar', await page.getByRole('button', { name: 'Editar descrição', exact: true }).isVisible())

  // --- Visualizar como tutor abre a prévia (tela 36) ---
  await preview.click()
  await page.getByText('A prévia não inicia um agendamento.', { exact: true }).waitFor({ timeout: 20000 })
  check('057 AC-ui Ver como tutor abre a prévia do tutor', await page.getByText('A prévia não inicia um agendamento.', { exact: true }).isVisible())
  await page.getByRole('button', { name: 'Voltar', exact: true }).filter({ visible: true }).click()
  await page.getByText('Descrição', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 })
  // A página rola dentro do MGScreen: fullPage não alcança as seções abaixo da primeira tela, então cada uma é capturada.
  await saveScreenshot(page, evidenceFile(plan, 'ui-review/b-mix35-perfil-390-completo.png'))
  for (const [title, file] of [['Área de atendimento', 'perfil-390-area'], ['Serviços e preços', 'perfil-390-servicos'], ['Horários de atendimento', 'perfil-390-horarios'], ['Fotos / Galeria', 'perfil-390-galeria']]) {
    await page.getByText(title, { exact: true }).scrollIntoViewIfNeeded()
    await saveScreenshot(page, evidenceFile(plan, `ui-review/b-mix35-${file}.png`))
  }

  // --- Desktop (1440) ---
  const wide = await openPage(browser, { viewport: 'desktop' })
  await loginProfessional(wide)
  await wide.getByRole('button', { name: 'Abrir perfil' }).click()
  await wide.getByRole('button', { name: 'Perfil público', exact: true }).click()
  await wide.getByText('Descrição', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 })
  check('AC-07 desktop 1440 mantém ações do cabeçalho visíveis', await wide.getByRole('button', { name: 'Visualizar como tutor', exact: true }).isVisible() && await wide.getByRole('button', { name: 'Editar foto', exact: true }).isVisible())
  await saveScreenshot(wide, evidenceFile(plan, 'ui-review/b-mix35-perfil-1440.png'))
  await wide.getByText('Serviços e preços', { exact: true }).scrollIntoViewIfNeeded()
  await saveScreenshot(wide, evidenceFile(plan, 'ui-review/b-mix35-perfil-1440-servicos.png'))
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
