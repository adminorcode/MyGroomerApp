import { Pressable, StyleSheet, View } from 'react-native'
import { CalendarClock } from 'lucide-react-native'
import MGChip from '../components/MGChip'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type TimeSlotOption = {
  id: string
  label: string
  disabled?: boolean
}

type Props = {
  /** When slots are provided, shows selectable chips. */
  slots?: TimeSlotOption[]
  selectedSlotId?: string
  onSelectSlot?: (id: string) => void
  /** Fallback datetime summary (current BookService flow). */
  dateTimeLabel?: string
  onPressDateTime?: () => void
  helperText?: string
  /** Título da grade. v1.1: legenda em caixa alta, por exemplo "Horários disponíveis · Brasília". */
  title?: string
}

export default function TimeSlotPicker({
  slots,
  selectedSlotId,
  onSelectSlot,
  dateTimeLabel,
  onPressDateTime,
  helperText,
  title = 'Horários disponíveis',
}: Props) {
  const { colors, space, radius } = useMGTheme()

  if (slots && slots.length > 0) {
    return (
      <View style={{ gap: space[2] }}>
        <MGText variant="caption" caps color="secondary" accessibilityRole="header">{title}</MGText>
        {/* v1.1 (D-04): quatro horários por linha; o escolhido tem borda 2 px `text.primary` e texto 800. */}
        <View style={[styles.wrap, { gap: space[2] }]}>
          {slots.map((slot) => (
            <View key={slot.id} style={styles.cell}>
            <MGChip
              label={slot.label}
              density="compact"
              selected={selectedSlotId === slot.id}
              disabled={slot.disabled}
              onPress={slot.disabled ? undefined : () => onSelectSlot?.(slot.id)}
            />
            </View>
          ))}
        </View>
        {/* CMP-15: indisponível tem texto e estado desabilitado, não só cor. */}
        {slots.some((slot) => slot.disabled) ? (
          <MGText variant="caption" color="secondary">
            Horários indisponíveis aparecem apagados e não podem ser escolhidos.
          </MGText>
        ) : null}
        {helperText ? (
          <MGText variant="caption" color="secondary">
            {helperText}
          </MGText>
        ) : null}
      </View>
    )
  }

  return (
    <View style={{ gap: space[2] }}>
      <MGText variant="label">Data e horário</MGText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dateTimeLabel ?? 'Escolher data e horário'}
        onPress={onPressDateTime}
        style={({ pressed }) => [
          styles.datetime,
          {
            borderColor: colors.border.subtle,
            backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
            borderRadius: radius.md,
            padding: space[3],
            minHeight: 52,
            gap: space[2],
          },
        ]}
      >
        <CalendarClock size={20} color={colors.text.primary} />
        <MGText variant="body">{dateTimeLabel ?? 'Escolher data e horário'}</MGText>
      </Pressable>
      {helperText ? (
        <MGText variant="caption" color="secondary">
          {helperText}
        </MGText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '22%',
    flexGrow: 1,
    maxWidth: '25%',
    minWidth: 64,
  },
  datetime: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
  },
})
