import { StyleSheet, View } from 'react-native'
import MGChip from './MGChip'
import MGText from './MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type MGFilterChipOption<T> = {
  value: T
  label: string
  /** Lido no lugar do rótulo (ex.: "Todas as situações" para "Todas"). */
  accessibilityLabel?: string
}

type Props<T> = {
  label: string
  options: MGFilterChipOption<T>[]
  value: T
  onChange: (value: T) => void
  /** testID de cada chip: `${testIDPrefix}-${valor ?? 'all'}`. */
  testIDPrefix: string
}

/**
 * 072 — grupo de filtros de escolha única (rótulo + chips em `radiogroup`) das listas de admin.
 * Vai dentro de `MGFilterBarItem width="auto"` no computador.
 */
export default function MGFilterChips<T extends string | number | null>({ label, options, value, onChange, testIDPrefix }: Props<T>) {
  const { space } = useMGTheme()
  const id = `${testIDPrefix}-label`
  return (
    <View style={{ gap: space[1] }}>
      <MGText variant="label" nativeID={id}>{label}</MGText>
      <View role="radiogroup" aria-labelledby={id} style={[styles.wrap, { columnGap: space[2] }]}>
        {options.map(option => (
          <MGChip
            key={String(option.value ?? 'all')}
            testID={`${testIDPrefix}-${option.value ?? 'all'}`}
            variant="filter"
            accessibilityRole="radio"
            label={option.label}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            selected={value === option.value}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
})
