import { StyleSheet, View } from 'react-native'
import MGAvatar from '../components/MGAvatar'
import MGBadge from '../components/MGBadge'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  name: string
  photoUrl?: string | null
  verified?: boolean
  ratingLabel?: string
  specialties?: string[]
  description?: string
}

export default function GroomerProfileHeader({
  name,
  photoUrl,
  verified = false,
  ratingLabel,
  specialties = [],
  description,
}: Props) {
  const { space, colors } = useMGTheme()

  return (
    <View accessibilityLabel={`Profissional ${name}`} style={[styles.wrap, { gap: space[3] }]}>
      <View style={[styles.row, { gap: space[3] }]}>
        <MGAvatar name={name} uri={photoUrl} kind="person" size={72} tone="teal" />
        <View style={styles.meta}>
          <MGText variant="heading" accessibilityRole="header">{name}</MGText>
          {/* v1.1 (plano 056): selos com ícone e texto; nota em neutro com estrela. */}
          <View style={[styles.row, { gap: space[2], marginTop: space[1], flexWrap: 'wrap' }]}>
            {verified ? <MGBadge label="Verificado" tone="success" icon={<MGIcon name="shield-check" size={12} color={colors.feedback.success} />} /> : null}
            {ratingLabel ? <MGBadge label={ratingLabel} tone="neutral" icon={<MGIcon name="star" size={12} color={colors.text.primary} fill={colors.text.primary} />} /> : null}
          </View>
        </View>
      </View>
      {specialties.length > 0 ? (
        <MGText variant="bodySmall" color="secondary">
          {specialties.join(' · ')}
        </MGText>
      ) : null}
      {description ? (
        <MGText variant="body">
          {description}
        </MGText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  meta: {
    flex: 1,
  },
})
