import { Ref, useRef, useState } from 'react'
import type { TextInput } from 'react-native'
import { MGTextField } from '../../design-system/components'
import { editPhone, formatPhone } from './phoneMask'

type Props = {
  label?: string
  /** Valor salvo: dígitos locais, texto mascarado ou E.164; a exibição é sempre mascarada. */
  value: string
  /** Recebe só os dígitos locais (DDD + número). */
  onChange: (digits: string) => void
  onBlur?: () => void
  editable?: boolean
  required?: boolean
  error?: string
  testID?: string
  ref?: Ref<TextInput>
}

/** Plano 055 (AC-mascara): telefone com máscara "(11) 91234-5678" enquanto a pessoa digita. */
export default function PhoneField({ label = 'Telefone', value, onChange, onBlur, editable = true, required, error, testID, ref }: Props) {
  const [selection, setSelection] = useState<{ start: number; end: number }>()
  const lastKey = useRef('')
  const shown = formatPhone(value)
  return (
    <MGTextField
      ref={ref}
      testID={testID}
      label={label}
      required={required}
      value={shown}
      placeholder="(11) 91234-5678"
      maxLength={20}
      keyboardType="phone-pad"
      autoComplete="tel"
      textContentType="telephoneNumber"
      autoCorrect={false}
      editable={editable}
      selection={selection}
      onKeyPress={event => { lastKey.current = event.nativeEvent.key }}
      onSelectionChange={event => setSelection(event.nativeEvent.selection)}
      onChangeText={next => {
        const edited = editPhone(shown, next, lastKey.current === 'Delete')
        lastKey.current = ''
        onChange(edited.digits)
        setSelection({ start: edited.caret, end: edited.caret })
      }}
      onBlur={onBlur}
      error={error}
    />
  )
}
