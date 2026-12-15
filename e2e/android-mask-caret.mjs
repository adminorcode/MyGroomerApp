// 074: cursor dos campos com máscara no Android.
// No Android, depois do onChangeText chega um onSelectionChange atrasado, com a posição do
// texto cru (sem máscara). Este spec reproduz isso no navegador: após cada digitação, manda
// um evento de seleção com a posição crua, como o Android faz.
import { evidenceFile, launchBrowser, openPage, openRegistrationWelcome, startRun } from './harness.mjs'

const run = startRun({ command: 'node e2e/android-mask-caret.mjs', evidence: evidenceFile('074-android-apk-homolog', 'android-mask-caret.log') })
const { check } = run
let browser
let page
const field = name => page.getByRole('textbox', { name, exact: true })
const button = name => page.getByRole('button', { name, exact: true })

// Depois que o React trata a digitação, reenvia `select` com a posição crua da tecla.
async function emulateAndroidStaleSelection() {
  await page.evaluate(() => {
    let raw = null
    // Captura antes do React: posição crua, com o texto ainda sem máscara.
    window.addEventListener('input', event => { raw = event.target instanceof HTMLInputElement ? event.target.selectionStart : null }, true)
    // Depois do React tratar a digitação e antes do evento de seleção do próprio navegador,
    // como acontece no Android.
    document.addEventListener('input', event => {
      const el = event.target
      if (!(el instanceof HTMLInputElement) || raw === null) return
      const position = raw
      queueMicrotask(() => queueMicrotask(() => {
        Object.defineProperty(el, 'selectionStart', { configurable: true, get: () => position })
        Object.defineProperty(el, 'selectionEnd', { configurable: true, get: () => position })
        // O onSelect do React é derivado de `selectionchange` no documento.
        document.dispatchEvent(new Event('selectionchange'))
        delete el.selectionStart
        delete el.selectionEnd
      }))
    })
  })
}

async function typeSlowly(name, digits) {
  for (const digit of digits) {
    await field(name).press(digit)
    await page.waitForTimeout(60)
  }
}

try {
  browser = await launchBrowser()
  page = await openPage(browser)
  await openRegistrationWelcome(page)
  await button('Sou profissional').click()
  await field('CPF / CNPJ').waitFor()
  await emulateAndroidStaleSelection()

  await field('CPF / CNPJ').click()
  await typeSlowly('CPF / CNPJ', '85253588000')
  const cpf = await field('CPF / CNPJ').inputValue()
  check(`AC-13 CPF digitado em ordem com o evento atrasado do Android (${cpf})`, cpf === '852.535.880-00')

  await field('Telefone').click()
  await typeSlowly('Telefone', '51991234567')
  const phone = await field('Telefone').inputValue()
  check(`AC-13 telefone digitado em ordem com o evento atrasado do Android (${phone})`, phone === '(51) 99123-4567')
} catch (error) {
  run.fail(error)
} finally {
  await run.finish(browser)
}
