import { NativeSyntheticEvent, Platform, TextInputChangeEventData } from 'react-native'
import { MGTextField } from '../../../design-system/components'
import { caretAfterDigits, countDigits, maskBrDate } from './adminBookingsModel'

type Props = {
  label: string
  value: string
  error?: string
  onChangeText: (masked: string) => void
  onBlur: () => void
  testID: string
}

type CaretTarget = { setSelectionRange?: (start: number, end: number) => void; selectionStart?: number | null }

/**
 * Campo de data `dd/mm/aaaa` (064, AC-mascara). A máscara entra na digitação e na colagem; no web
 * o cursor fica depois do mesmo dígito quando se edita no meio ou se apaga uma barra.
 */
export default function AdminDateField({ label, value, error, onChangeText, onBlur, testID }: Props) {
  const handleChange = (event: NativeSyntheticEvent<TextInputChangeEventData>) => {
    const raw = event.nativeEvent.text
    const masked = maskBrDate(raw)
    if (Platform.OS === 'web') {
      const target = (event as unknown as { target?: CaretTarget }).target
      const caret = target?.selectionStart
      if (target && typeof caret === 'number') {
        const position = caretAfterDigits(masked, countDigits(raw.slice(0, caret)))
        // Depois do React reaplicar o valor controlado (que joga o cursor para o fim).
        setTimeout(() => target.setSelectionRange?.(position, position), 0)
      }
    }
    onChangeText(masked)
  }

  return (
    <MGTextField
      label={label}
      value={value}
      onChange={handleChange}
      onBlur={onBlur}
      error={error}
      placeholder="dd/mm/aaaa"
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={10}
      autoComplete="off"
      testID={testID}
      compact
    />
  )
}
