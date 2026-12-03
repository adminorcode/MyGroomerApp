// Plano 053 — Design system v1.1. Mede o showcase (Perfil → Design System) com estilo computado.
// FE-01 cores, FE-02 fontes, FE-03 alturas e área tocável, FE-04 seleção (D-04),
// FE-05 campo em foco e em erro, FE-06 sem rolagem horizontal nem sobreposição. FE-07 é a suíte mix-*.
import { evidenceFile, launchBrowser, loginTutor, openPage, saveScreenshot, startRun, writeEvidence } from './harness.mjs'

const PLAN = '053-design-system-v11'
const session = startRun({
  command: 'node e2e/design-system-foundation.mjs',
  evidence: evidenceFile(PLAN, 'design-system-foundation.log'),
})
const { check } = session

// Escopo 1 do plano: token → valor.
const TOKENS = {
  'action-primary': '#C42D6F',
  'action-primaryPressed': '#A3225A',
  'action-link': '#B01256',
  'focus-ring': '#6E193E',
  'surface-canvas': '#F7F3F1',
  'surface-default': '#FFFFFF',
  'surface-band': '#FBF1EC',
  'surface-supportSubtle': '#CFEAE8',
  'text-primary': '#492F35',
  'text-secondary': '#60595B',
  'support-default': '#007A77',
  'support-strong': '#00625F',
  'border-subtle': '#E6DEDA',
  'border-control': '#8F8582',
  'state-disabledSurface': '#EFE8E4',
  'state-disabledText': '#776F71',
  'feedback-success': '#2A5817',
  'feedback-warning': '#6E3D00',
  'feedback-error': '#8C3A22',
  'feedback-info': '#004F7C',
}

const SIZES = { sm: 32, md: 44, lg: 48 }
const TOUCH = 44
const PATTERNS = [
  'pattern-step-progress',
  'pattern-step-footer',
  'pattern-band-sheet',
  'pattern-milestone-header',
  'pattern-success-hero',
  'pattern-option-card',
  'pattern-checkbox-row',
]

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

function near(value, expected, tolerance = 0.5) {
  return typeof value === 'number' && Math.abs(value - expected) <= tolerance
}

async function openShowcase(page) {
  await loginTutor(page)
  await page.getByRole('button', { name: 'Abrir perfil', exact: true }).click()
  const entry = page.getByRole('button', { name: 'Design System' }).filter({ visible: true }).first()
  await entry.waitFor({ timeout: 20000 })
  await entry.click()
  await page.getByTestId('ds-showcase').waitFor({ timeout: 20000 })
  await page.evaluate(() => document.fonts.ready)
}

/** Mede caixas e estilos pelo data-testid. */
async function measure(page, ids) {
  return page.evaluate((list) => {
    const out = {}
    for (const id of list) {
      const el = document.querySelector(`[data-testid="${id}"]`)
      if (!el) {
        out[id] = null
        continue
      }
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      out[id] = {
        width: r.width,
        height: r.height,
        backgroundColor: s.backgroundColor,
        borderTopWidth: parseFloat(s.borderTopWidth),
        borderTopColor: s.borderTopColor,
        fontFamily: s.fontFamily,
      }
    }
    return out
  }, ids)
}

async function runMobile(browser) {
  const page = await openPage(browser, { viewport: 'mobile' })
  await openShowcase(page)
  await saveScreenshot(page, evidenceFile(PLAN, 'ui-review/showcase-390.png'), { fullPage: true })
  // Capturas por bloco: o showcase rola dentro do app, então a página inteira não aparece num print só.
  for (const id of [...PATTERNS, 'button-lg', 'button-md', 'button-sm', 'chip-selected-box', 'field-error', 'field-focus']) {
    const target = page.getByTestId(id).first()
    if (await target.count()) {
      await target.scrollIntoViewIfNeeded()
      await writeEvidence(evidenceFile(PLAN, `ui-review/showcase-390-${id}.png`), await target.screenshot())
    }
  }

  // FE-01 — cores computadas dos swatches.
  const swatchIds = Object.keys(TOKENS).map((name) => `swatch-${name}`)
  const swatches = await measure(page, swatchIds)
  const wrong = Object.entries(TOKENS)
    .filter(([name, hex]) => swatches[`swatch-${name}`]?.backgroundColor !== rgb(hex))
    .map(([name, hex]) => `${name}=${swatches[`swatch-${name}`]?.backgroundColor ?? 'ausente'} (esperado ${hex})`)
  check('FE-01 AC-01 cores dos tokens batem com o escopo 1', wrong.length === 0, wrong.join('; '))

  // FE-02 — fontes computadas e carregadas.
  const type = await measure(page, ['type-display', 'type-heading', 'type-subheading', 'type-numeric', 'type-numeric-large', 'type-body', 'type-label', 'type-caption-caps'])
  const display = ['type-display', 'type-heading', 'type-subheading', 'type-numeric', 'type-numeric-large']
  const displayFaces = display.map((id) => `${id}=${type[id]?.fontFamily}`).join(' | ')
  check('FE-02 AC-03 display, heading e numeric em Nunito 800', display.every((id) => type[id]?.fontFamily?.includes('Nunito-ExtraBold')), displayFaces)
  check('FE-02 AC-03 body em Nunito Sans', type['type-body']?.fontFamily?.includes('NunitoSans-Regular') ?? false, type['type-body']?.fontFamily)
  check('FE-02 caption caps em Nunito Sans 600', type['type-caption-caps']?.fontFamily?.includes('NunitoSans-SemiBold') ?? false, type['type-caption-caps']?.fontFamily)
  const fontsLoaded = await page.evaluate(() => ({
    nunito: document.fonts.check('16px "Nunito-ExtraBold"'),
    sans: document.fonts.check('16px "NunitoSans-Regular"'),
  }))
  check('FE-02 Nunito 800 e Nunito Sans carregadas no web', fontsLoaded.nunito && fontsLoaded.sans, JSON.stringify(fontsLoaded))
  const outfit = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter((el) => getComputedStyle(el).fontFamily.includes('Outfit')).length)
  check('FE-02 AC-03 nenhum texto em Outfit', outfit === 0, `${outfit} elementos`)

  // FE-03 — alturas visíveis e área tocável.
  const controlIds = []
  for (const size of Object.keys(SIZES)) {
    controlIds.push(`button-${size}`, `button-${size}-box`, `button-icon-${size}`, `button-icon-${size}-box`, `chip-${size}`, `chip-${size}-box`, `field-${size}`, `field-${size}-touch`)
  }
  const controls = await measure(page, controlIds)
  for (const [size, height] of Object.entries(SIZES)) {
    const button = controls[`button-${size}-box`]
    const buttonTouch = controls[`button-${size}`]
    check(`FE-03 AC-05 botão ${size} mede ${height}`, near(button?.height, height), `${button?.height}`)
    check(`FE-03 AC-05 botão ${size} com área tocável ≥ 44 × 44`, buttonTouch?.height >= TOUCH - 0.5 && buttonTouch?.width >= TOUCH - 0.5, `${buttonTouch?.width}×${buttonTouch?.height}`)
    const icon = controls[`button-icon-${size}-box`]
    const iconTouch = controls[`button-icon-${size}`]
    check(`FE-03 botão só com ícone ${size} mede ${height} × ${height}`, near(icon?.height, height) && near(icon?.width, height), `${icon?.width}×${icon?.height}`)
    check(`FE-03 botão só com ícone ${size} com área tocável ≥ 44 × 44`, iconTouch?.height >= TOUCH - 0.5 && iconTouch?.width >= TOUCH - 0.5, `${iconTouch?.width}×${iconTouch?.height}`)
    const chip = controls[`chip-${size}-box`]
    const chipTouch = controls[`chip-${size}`]
    check(`FE-03 AC-05 chip ${size} mede ${height}`, near(chip?.height, height), `${chip?.height}`)
    check(`FE-03 AC-05 chip ${size} com área tocável ≥ 44 × 44`, chipTouch?.height >= TOUCH - 0.5 && chipTouch?.width >= TOUCH - 0.5, `${chipTouch?.width}×${chipTouch?.height}`)
    const field = controls[`field-${size}`]
    const fieldTouch = controls[`field-${size}-touch`]
    check(`FE-03 AC-05 campo ${size} mede ${height}`, near(field?.height, height), `${field?.height}`)
    check(`FE-03 AC-05 campo ${size} com área tocável ≥ 44`, fieldTouch?.height >= TOUCH - 0.5 && fieldTouch?.width >= TOUCH - 0.5, `${fieldTouch?.width}×${fieldTouch?.height}`)
  }

  // FE-04 — seleção D-04 em chip e OptionCard.
  const selection = await page.evaluate(() => {
    const read = (id) => {
      const el = document.querySelector(`[data-testid="${id}"]`)
      if (!el) return null
      const s = getComputedStyle(el)
      const label = el.querySelector('[dir="auto"]') ?? el
      return {
        backgroundColor: s.backgroundColor,
        borderTopWidth: parseFloat(s.borderTopWidth),
        borderTopColor: s.borderTopColor,
        labelFont: getComputedStyle(label).fontFamily,
      }
    }
    return {
      chipOn: read('chip-selected-box'),
      chipOff: read('chip-unselected-box'),
      optionOn: read('option-selected'),
      optionOnLabel: read('option-selected-label'),
      optionOff: read('option-unselected'),
    }
  })
  const d04 = (box, font) =>
    box?.backgroundColor === rgb('#FFFFFF') && near(box?.borderTopWidth, 2) && box?.borderTopColor === rgb('#492F35') && (font ?? '').includes('NunitoSans-ExtraBold')
  check('FE-04 AC-06 chip selecionado: fundo branco, borda 2 px #492F35, texto 800', d04(selection.chipOn, selection.chipOn?.labelFont), JSON.stringify(selection.chipOn))
  check(
    'FE-04 chip não selecionado: borda 1 px border.subtle',
    selection.chipOff?.backgroundColor === rgb('#FFFFFF') && near(selection.chipOff?.borderTopWidth, 1) && selection.chipOff?.borderTopColor === rgb('#E6DEDA'),
    JSON.stringify(selection.chipOff),
  )
  check('FE-04 AC-06 OptionCard selecionado segue a D-04', d04(selection.optionOn, selection.optionOnLabel?.labelFont), JSON.stringify({ box: selection.optionOn, label: selection.optionOnLabel?.labelFont }))
  check('FE-04 OptionCard não selecionado em branco com borda subtle', selection.optionOff?.backgroundColor === rgb('#FFFFFF') && selection.optionOff?.borderTopColor === rgb('#E6DEDA'), JSON.stringify(selection.optionOff))
  // Alterna a escolha pelo papel acessível e confere que a seleção segue o toque.
  await page.getByRole('radio', { name: /Pequeno/ }).click()
  const swapped = await page.getByRole('radio', { name: /Pequeno/ }).getAttribute('aria-checked')
  check('FE-04 OptionCard troca a seleção pelo toque', swapped === 'true', `aria-checked=${swapped}`)

  // FE-05 — campo em foco e em erro.
  const focusField = page.getByTestId('field-focus')
  await focusField.scrollIntoViewIfNeeded()
  const rest = (await measure(page, ['field-focus']))['field-focus']
  check('FE-05 campo em repouso com 1 px border.control', near(rest?.borderTopWidth, 1) && rest?.borderTopColor === rgb('#8F8582'), JSON.stringify(rest))
  await focusField.click()
  const focused = (await measure(page, ['field-focus']))['field-focus']
  check('FE-05 campo em foco com borda 2 px focus.ring', near(focused?.borderTopWidth, 2) && focused?.borderTopColor === rgb('#6E193E'), JSON.stringify(focused))
  const errorField = (await measure(page, ['field-error']))['field-error']
  check('FE-05 campo em erro com borda 2 px feedback.error', near(errorField?.borderTopWidth, 2) && errorField?.borderTopColor === rgb('#8C3A22'), JSON.stringify(errorField))
  const errorMessage = page.getByRole('alert').filter({ hasText: 'Informe um valor válido' })
  check('FE-05 campo em erro mostra a mensagem', (await errorMessage.count()) > 0 && await errorMessage.first().isVisible())
  await saveScreenshot(page, evidenceFile(PLAN, 'ui-review/showcase-campos-390.png'))

  // AC-07 — os sete padrões existem no showcase.
  const patterns = await measure(page, PATTERNS)
  const missing = PATTERNS.filter((id) => !patterns[id] || patterns[id].height <= 0)
  check('AC-07 os sete padrões aparecem no showcase', missing.length === 0, missing.join(', '))
  const checkbox = page.getByRole('checkbox', { name: 'Tem alergia' })
  const revealed = await page.getByTestId('checkbox-checked-reveal').count()
  await checkbox.click()
  const hidden = await page.getByTestId('checkbox-checked-reveal').count()
  check('CheckboxRow revela o campo só quando marcado', revealed === 1 && hidden === 0, `antes=${revealed} depois=${hidden}`)
  const box = (await measure(page, ['checkbox-unchecked-box']))['checkbox-unchecked-box']
  check('CheckboxRow desmarcado com borda border.control', box?.borderTopColor === rgb('#8F8582'), JSON.stringify(box))

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('FE-06 AC-08 sem rolagem horizontal em 390 px', overflow <= 0, `${overflow}px`)

  await page.context().close()
}

async function runDesktop(browser) {
  const page = await openPage(browser, { viewport: 'desktop' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await openShowcase(page)
  await saveScreenshot(page, evidenceFile(PLAN, 'ui-review/showcase-1280.png'), { fullPage: true })
  const layout = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="ds-showcase"]')
    const overflow = document.documentElement.scrollWidth - window.innerWidth
    const children = root ? Array.from(root.children).map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0) : []
    const overlaps = []
    for (let i = 1; i < children.length; i += 1) {
      if (children[i].top < children[i - 1].bottom - 1) overlaps.push(i)
    }
    const outside = root ? Array.from(root.querySelectorAll('*')).filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.right > window.innerWidth + 1
    }).length : -1
    return { overflow, overlaps, outside, count: children.length }
  })
  check('FE-06 sem rolagem horizontal em 1280 × 800', layout.overflow <= 0, `${layout.overflow}px`)
  check('FE-06 seções do showcase sem sobreposição', layout.count > 0 && layout.overlaps.length === 0, `sobrepostas=${layout.overlaps.join(',')}`)
  check('FE-06 nenhum elemento passa da borda direita', layout.outside === 0, `${layout.outside}`)
  await page.context().close()
}

async function run() {
  const browser = await launchBrowser()
  await runMobile(browser)
  await runDesktop(browser)
  console.log(JSON.stringify({ passed: session.failures.length === 0, failures: session.failures }))
  await session.finish(browser)
}

run().catch(async (error) => {
  session.fail(error)
  await session.finish()
})
