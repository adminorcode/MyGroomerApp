import { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import MGCard from '../components/MGCard'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export default function AddressPlaceCard({ children }: { children: ReactNode }) {
  const { space } = useMGTheme()
  return (
    <MGCard>
      <View style={{ gap: space[3] }}>{children}</View>
    </MGCard>
  )
}

export function AddressMapPlaceholder({ label, accessibilityLabel = 'Mapa sem ponto' }: { label: string, accessibilityLabel?: string }) {
  const { colors, radius, space } = useMGTheme()
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      style={{
        height: 240,
        borderRadius: radius.lg,
        backgroundColor: colors.surface.canvas,
        borderWidth: 1,
        borderColor: colors.border.subtle,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[2],
        paddingHorizontal: space[5],
      }}
    >
      <MGIcon name="map-pin" size={28} color={colors.action.primary} />
      <MGText variant="body" color="secondary" style={{ textAlign: 'center' }}>{label}</MGText>
    </View>
  )
}

type AddressListCardProps = {
  /** Rótulo visível ("Casa", "Trabalho", "Outros"). */
  title: string
  /** Ícone Lucide do rótulo: `house`, `building-2` ou `map-pin`. */
  icon: 'house' | 'building-2' | 'map-pin'
  address: string
  complement?: string | null
  isDefault?: boolean
  onPress: () => void
  testID?: string
}

/**
 * Plano 056, AC-04: endereço salvo em cartão branco com o ícone do rótulo num
 * quadrado `surface.canvas`, selo "Padrão" em contorno e seta à direita.
 */
export function AddressListCard({ title, icon, address, complement, isDefault = false, onPress, testID }: AddressListCardProps) {
  const { colors, radius, space, fonts } = useMGTheme()
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${address}${complement ? `. ${complement}` : ''}${isDefault ? '. Padrão' : ''}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[3] + space[0.5],
        paddingHorizontal: space[3],
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border.subtle,
        backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.surface.canvas, alignItems: 'center', justifyContent: 'center' }}>
        <MGIcon name={icon} size={18} color={colors.text.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: space[0.5] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' }}>
          <MGText variant="title" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{title}</MGText>
          {isDefault ? (
            <View testID={testID ? `${testID}-default` : undefined} style={{ paddingHorizontal: space[2], paddingVertical: space[0.5], borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border.subtle }}>
              <MGText variant="caption" style={{ fontFamily: fonts.bold, fontWeight: 'normal' }}>Padrão</MGText>
            </View>
          ) : null}
        </View>
        <MGText variant="bodySmall" color="secondary">{address}</MGText>
        {complement ? <MGText variant="caption" color="secondary">{complement}</MGText> : null}
      </View>
      <MGIcon name="chevron-right" size={20} color={colors.text.primary} />
    </Pressable>
  )
}
