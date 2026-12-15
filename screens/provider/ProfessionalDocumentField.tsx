import { Ref, useRef, useState } from 'react'
import type { TextInput } from 'react-native'
import { MGTextField } from '../../design-system/components'
import { editDocument, formatDocument } from './documentMask'

type Props = {
  value: string
  onChange: (digits: string) => void
  onBlur: () => void
  editable: boolean
  error?: string
  ref?: Ref<TextInput>
}

export default function ProfessionalDocumentField({ value, onChange, onBlur, editable, error, ref }: Props) {
  const [selection, setSelection] = useState<{ start: number; end: number }>()
  const lastKey = useRef('')
  return (
    <MGTextField
      ref={ref}
      required
      label="CPF / CNPJ"
      value={formatDocument(value)}
      maxLength={18}
      keyboardType="number-pad"
      autoCorrect={false}
      editable={editable}
      selection={selection}
      onKeyPress={event => { lastKey.current = event.nativeEvent.key }}
      onSelectionChange={event => setSelection(event.nativeEvent.selection)}
      onChangeText={next => {
        const edited = editDocument(formatDocument(value), next, lastKey.current === 'Delete')
        lastKey.current = ''
        onChange(edited.digits)
        setSelection({ start: edited.caret, end: edited.caret })
      }}
      onBlur={onBlur}
      error={error}
    />
  )
}
