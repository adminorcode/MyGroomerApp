import { createElement, useState } from 'react'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { MG_FIELD_HEIGHT } from '../../design-system/components/MGTextField'

type Props = {
  value: Date
  minimumDate?: Date
  onChange?: (event: { type: string }, value?: Date) => void
  mode?: string
  display?: string
}

function localDateTime(value: Date) {
  const adjusted = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return adjusted.toISOString().slice(0, 16)
}

export default function ServiceDateTimePicker({ value, minimumDate, onChange }: Props) {
  const { colors } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const borderColor = focused ? colors.focus.ring : colors.border.subtle
  return createElement('input', {
    type: 'datetime-local',
    'aria-label': 'Data e hora do atendimento',
    value: localDateTime(value),
    min: minimumDate ? localDateTime(minimumDate) : undefined,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const selected = new Date(event.target.value)
      if (!Number.isNaN(selected.getTime())) onChange?.({ type: 'set' }, selected)
    },
    style: {
      boxSizing: 'border-box',
      height: MG_FIELD_HEIGHT,
      minHeight: MG_FIELD_HEIGHT,
      maxHeight: MG_FIELD_HEIGHT,
      padding: '0 12px',
      borderRadius: 8,
      border: `2px solid ${borderColor}`,
      backgroundColor: colors.surface.default,
      color: colors.text.primary,
      fontSize: 16,
      outline: 'none',
    },
  })
}
