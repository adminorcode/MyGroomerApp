import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

export type FieldOption = {
  key: string
  label: string
  caption?: string
  accessibilityLabel?: string
  onPress: () => void
}

type Props = {
  options: FieldOption[]
  /** Toque fora da lista. */
  onDismiss: () => void
  /** Toque ou foco numa opção: cancela o fechamento agendado pelo blur do campo. */
  onHold: () => void
  /** Foco saiu de uma opção: agenda o fechamento, como no blur do campo. */
  onRelease: () => void
}

/** Opções de um campo com sugestões: lista colada ao campo, por cima do que vem depois. */
export function FieldOptions({ options, onDismiss, onHold, onRelease }: Props) {
  const { colors, elevation, radius, space } = useMGTheme()
  return (
    <View>
      <Pressable
        accessible={false}
        focusable={false}
        tabIndex={-1}
        onPress={onDismiss}
        style={{ position: 'absolute', left: -32, right: -32, top: 0, height: 640, zIndex: 0 }}
      />
      <View
        style={{
          maxHeight: 240,
          backgroundColor: colors.surface.default,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border.subtle,
          overflow: 'hidden',
          zIndex: 1,
          ...elevation.overlay,
        }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          style={{ maxHeight: 240, backgroundColor: colors.surface.default }}
          // Role omits listbox; the assertion keeps the DOM role listbox.
          role={'listbox' as 'list'}
        >
          {options.map((item, index) => (
            <Pressable
              key={item.key}
              role="option"
              accessibilityLabel={item.accessibilityLabel ?? item.label}
              onPressIn={onHold}
              onFocus={onHold}
              onBlur={onRelease}
              onPress={item.onPress}
              style={({ pressed }) => ({
                minHeight: 48,
                justifyContent: 'center',
                paddingHorizontal: space[3],
                paddingVertical: space[2],
                backgroundColor: pressed ? colors.surface.band : colors.surface.default,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: colors.border.subtle,
              })}
            >
              <MGText variant="body">{item.label}</MGText>
              {item.caption ? <MGText variant="caption" color="secondary">{item.caption}</MGText> : null}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  )
}

/** Espera de uma parte da tela: pequena, com texto, sem bloquear o resto. */
export function FieldWait({ label }: { label: string }) {
  const { colors, radius, space, elevation } = useMGTheme()
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        paddingHorizontal: space[3],
        backgroundColor: colors.surface.default,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border.subtle,
        ...elevation.low,
      }}
    >
      <ActivityIndicator size="small" color={colors.action.primary} />
      <MGText variant="body">{label}</MGText>
    </View>
  )
}
