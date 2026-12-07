import { space as tokSpace } from '../tokens'
import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import MGAvatar from '../components/MGAvatar'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type GroomerSearchCardProps = {
  name: string
  subtitle?: string
  /** Serviços do groomer que atendem à busca, listados no cartão. */
  services?: string[]
  ratingLabel?: string
  priceLabel?: string
  coverageLabel?: string
  photoUrl?: string | null
  onPress?: () => void
  showChevron?: boolean
  variant?: 'compact' | 'discovery'
  verified?: boolean
  reviewCount?: number
  distanceLabel?: string
  availabilityLabel?: string
  homeLabel?: string
  favorite?: boolean
  onFavorite?: () => void
}

export default function GroomerSearchCard({
  name,
  subtitle,
  services,
  ratingLabel,
  priceLabel,
  coverageLabel,
  photoUrl,
  onPress,
  showChevron = true,
  variant = 'compact',
  verified = false,
  reviewCount = 0,
  distanceLabel,
  availabilityLabel,
  homeLabel,
  favorite = false,
  onFavorite,
}: GroomerSearchCardProps) {
  const { colors, space, radius, elevation, fonts } = useMGTheme()
  if (variant === 'discovery') {
    const ratingText = ratingLabel
      ? `${ratingLabel}${reviewCount > 0 ? ` (${reviewCount})` : ''}`
      : 'Novo'
    const ratingA11y = ratingLabel
      ? `Nota ${ratingLabel}${reviewCount > 0 ? `, ${reviewCount} ${reviewCount === 1 ? 'avaliação' : 'avaliações'}` : ''}`
      : 'Sem avaliações'
    // v1.1 (plano 056, SRCH-06): o cartão inteiro abre o perfil ("<nome>, ver perfil"), sem botão "Ver perfil".
    // Linha 1: avatar, nome + verificado, serviços e "a partir de" + preço. Linha 2: nota, distância, selos e favorito.
    const body = (
      <>
        <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start' }}>
          <MGAvatar name={name} uri={photoUrl} kind="person" size={44} tone="teal" />
          <View style={[styles.content, { gap: space[0.5], minWidth: 0 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
              <MGText variant="title" numberOfLines={2} style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{name}</MGText>
              {verified ? <MGIcon name="badge-check" size={16} color={colors.support.default} accessibilityLabel="Verificado" decorative={false} /> : null}
            </View>
            {services && services.length > 0 ? (
              <MGText variant="bodySmall" color="secondary" numberOfLines={2}>{services.join(' · ')}</MGText>
            ) : null}
          </View>
          {priceLabel ? (
            <View style={{ alignItems: 'flex-end' }} accessible accessibilityLabel={`A partir de ${priceLabel}`}>
              <MGText variant="caption" color="secondary">a partir de</MGText>
              <MGText variant="subheading" color="support" style={{ fontFamily: fonts.display }}>{priceLabel}</MGText>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <View style={[styles.meta, { columnGap: space[3], rowGap: space[2] }]}>
            <View style={styles.inline} accessible accessibilityLabel={ratingA11y}>
              <MGIcon name="star" size={14} color={colors.text.primary} fill={colors.text.primary} />
              <MGText variant="bodySmall" style={{ fontFamily: fonts.bold, fontWeight: 'normal' }}>{ratingText}</MGText>
            </View>
            {distanceLabel ? (
              <View style={styles.inline}>
                <MGIcon name="map-pin" size={14} color={colors.text.secondary} />
                <MGText variant="bodySmall" color="secondary">{distanceLabel}</MGText>
              </View>
            ) : null}
            {availabilityLabel ? <Badge label={availabilityLabel} icon={availabilityLabel === 'Disponível hoje' ? 'zap' : 'calendar-days'} tone="availability" /> : null}
            {homeLabel ? <Badge label={homeLabel} icon="house" tone="neutral" /> : null}
          </View>
          {onFavorite ? <View style={styles.iconHit} /> : null}
        </View>
      </>
    )
    const favoriteButton = onFavorite ? (
      <Pressable
        testID="groomer-card-favorite"
        accessibilityRole="button"
        accessibilityLabel={favorite ? 'Remover dos favoritos' : 'Favoritar'}
        accessibilityState={{ selected: favorite }}
        aria-pressed={favorite}
        onPress={onFavorite}
        style={({ pressed }) => [styles.iconHit, styles.favorite, { right: space[3], bottom: space[3], borderRadius: radius.md, backgroundColor: pressed ? colors.surface.canvas : 'transparent' }]}
      >
        <MGIcon name="heart" size={20} color={colors.action.link} fill={favorite ? colors.action.link : 'none'} />
      </Pressable>
    ) : null
    const frame = {
      borderColor: colors.border.subtle,
      borderRadius: radius.lg,
      padding: space[3],
      marginBottom: space[3],
      flexDirection: 'column' as const,
      alignItems: 'stretch' as const,
      gap: space[2],
      backgroundColor: colors.surface.default,
    }
    // O cartão é um botão de fundo ("<nome>, ver perfil"); o conteúdo não captura toque e o favorito fica por cima,
    // irmão do botão, para o toque no coração não abrir o perfil e não haver botão dentro de botão.
    return (
      <View style={[styles.card, frame]}>
        {onPress ? (
          <Pressable
            testID="groomer-search-card"
            accessibilityRole="button"
            accessibilityLabel={`${name}, ver perfil`}
            onPress={onPress}
            style={({ pressed }) => [StyleSheet.absoluteFill, { borderRadius: radius.lg, backgroundColor: pressed ? colors.surface.canvas : 'transparent' }]}
          />
        ) : null}
        <View pointerEvents="none" style={{ gap: space[2] }}>{body}</View>
        {favoriteButton}
      </View>
    )
  }
  const meta = [priceLabel, coverageLabel, ratingLabel].filter(Boolean).join(' · ')
  const details = [coverageLabel, ratingLabel].filter(Boolean).join(' · ')

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`${name}`, subtitle, services && services.length > 0 ? services.join(', ') : null, meta].filter(Boolean).join('. ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        elevation.low,
        {
          backgroundColor: colors.surface.default,
          borderColor: colors.border.subtle,
          borderRadius: radius.lg,
          padding: space[4],
          marginBottom: space[2],
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      {/* CMP-11 / R3: avatar do profissional em teal sólido, com texto branco. */}
      <MGAvatar name={name} uri={photoUrl} kind="person" size={64} tone="teal" />
      <View style={[styles.content, { marginLeft: space[3] }]}>
        <MGText variant="title" numberOfLines={2}>
          {name}
        </MGText>
        {subtitle ? (
          <MGText variant="bodySmall" color="secondary" numberOfLines={2}>
            {subtitle}
          </MGText>
        ) : null}
        {services && services.length > 0 ? (
          <MGText variant="bodySmall" numberOfLines={2} style={{ marginTop: space[1] }}>
            {services.join(' · ')}
          </MGText>
        ) : null}
        {priceLabel ? (
          <MGText variant="numeric" color="support" numberOfLines={1} style={{ marginTop: space[1] }}>
            {priceLabel}
          </MGText>
        ) : null}
        {details ? (
          <MGText variant="caption" color="secondary" style={{ marginTop: space[1] }}>
            {details}
          </MGText>
        ) : null}
      </View>
      {showChevron ? <ChevronRight size={20} color={colors.text.secondary} /> : null}
    </Pressable>
  )
}

function Badge({ label, icon, tone }: { label: string, icon: 'calendar-days' | 'house' | 'zap', tone: 'availability' | 'neutral' }) {
  const { colors, space, radius } = useMGTheme()
  const availability = tone === 'availability'
  const color = availability ? colors.feedback.success : colors.text.primary
  return (
    <View style={[styles.badge, {
      backgroundColor: availability ? colors.feedback.successSurface : colors.surface.canvas,
      borderRadius: radius.md,
      paddingHorizontal: space[2],
      paddingVertical: space[1],
      gap: space[1],
      maxWidth: '100%',
    }]}>
      <MGIcon name={icon} size={14} color={color} />
      <MGText variant="caption" style={{ color, flexShrink: 1 }}>{label}</MGText>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokSpace[1],
  },
  meta: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokSpace[1],
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokSpace[1],
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  favorite: {
    position: 'absolute',
  },
  iconHit: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
