import { Pressable, StyleSheet, Text, View } from 'react-native'
import { MGIcon } from '../../design-system/components'
import { control } from '../../design-system/tokens'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { RequestGroupFilter } from '../../types/request.types'
import { REQUEST_TABS } from './requestsModel'

type Props = {
  value: RequestGroupFilter
  onChange: (group: RequestGroupFilter) => void
}

// v1.1 (057): ordem do canvas — Pendentes primeiro, Todas por último.
const ORDER: RequestGroupFilter[] = ['pending', 'accepted', 'rejected', 'all']
const TABS = [...REQUEST_TABS].sort((left, right) => ORDER.indexOf(left.id) - ORDER.indexOf(right.id))

/**
 * Abas por grupo no visual de chip sm com a seleção da D-04 (fundo branco, borda 2 px
 * `text.primary`, texto 800 e check). Papel `tab` para leitor de tela. Os rótulos
 * nunca truncam: quando a linha não comporta as quatro, elas quebram em duas linhas.
 */
export default function RequestGroupTabs({ value, onChange }: Props) {
  const { colors, space, fonts, textStyles } = useMGTheme()
  const metrics = control.sm
  const touchPad = Math.ceil((control.touch - metrics.height) / 2)
  return (
    <View accessibilityRole="tablist" style={[styles.list, { columnGap: space[2] }]}>
      {TABS.map(tab => {
        const selected = tab.id === value
        const border = selected ? 2 : 1
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => onChange(tab.id)}
            style={{ paddingVertical: touchPad, minHeight: control.touch, justifyContent: 'center' }}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.chip,
                  {
                    height: metrics.height,
                    borderRadius: metrics.radius,
                    borderWidth: border,
                    borderColor: selected ? colors.text.primary : colors.border.subtle,
                    backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
                    paddingHorizontal: space[2] + 2 - (border - 1),
                    gap: space[1],
                  },
                ]}
              >
                {selected ? <MGIcon name="check" size={14} strokeWidth={3} color={colors.text.primary} /> : null}
                <Text
                  numberOfLines={1}
                  style={{
                    color: colors.text.primary,
                    fontFamily: selected ? fonts.extrabold : fonts.semibold,
                    fontSize: textStyles.label.fontSize,
                    lineHeight: textStyles.label.lineHeight,
                  }}
                >
                  {tab.label}
                </Text>
              </View>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
})
