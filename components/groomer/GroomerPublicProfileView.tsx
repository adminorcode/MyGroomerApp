import { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { MGCard, MGEmptyState, MGIcon, MGText } from '../../design-system/components'
import { MGArtworkDuo } from '../../design-system/components/MGArtwork'
import { GroomerProfileHeader } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import ProfileGallery from './ProfileGallery'
import PublicAreaSummary from './PublicAreaSummary'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { onlySpeciesLabel, servicePriceLines } from '../../utils/serviceSpecies'
import { profileRatingLabel, scheduleDays, scheduleText, weekdayLabel } from '../../utils/publicProfile'
import { travelFeeProfileLabel } from '../../utils/travelFee'
import { useProviderReviews } from '../../hooks/useReviews'
import { PublicProfile, PublicProfileScheduleDay, PublicProfileService } from '../../types/provider.types'

type Props = {
  profile: PublicProfile
  mode: 'booking' | 'preview'
  selectedServiceId?: string | null
  onSelectService?: (id: string) => void
}

export default function GroomerPublicProfileView({ profile, mode, selectedServiceId, onSelectService }: Props) {
  const { colors, space, radius, fonts } = useMGTheme()
  const uploadedPhoto = useAuthorizedImage(profile.photo_id ? `/providers/public-photo/${profile.provider_id}` : null)
  const photoUrl = uploadedPhoto ?? profile.photo_url ?? null
  const days = scheduleDays(profile.schedule)
  const description = profile.attendance_rules?.trim() ? profile.attendance_rules : null
  const travelFeeLabel = travelFeeProfileLabel(profile.travel_fee)
  const services = profile.services ?? []
  const reviews = useProviderReviews(profile.user_id)

  return (
    <View style={{ gap: space[5] }}>
      {!photoUrl && !profile.photo_id && mode === 'booking' ? (
        <View style={{ backgroundColor: colors.surface.band, borderRadius: radius.lg, alignItems: 'center', padding: space[4] }}>
          <MGArtworkDuo dog="poodle" cat="fluffy-cat" width={216} />
        </View>
      ) : null}
      {/* Cabeçalho já é o destaque teal (avatar CMP-11): sem cartão branco por fora. */}
      <GroomerProfileHeader
        name={profile.name}
        photoUrl={photoUrl}
        verified={profile.is_verified === true}
        ratingLabel={profileRatingLabel(profile.average_rating, profile.review_count)}
        specialties={services.map(service => service.name)}
      />

      <Section icon="star" title="Avaliações">
        {reviews.isLoading ? (
          <MGText variant="bodySmall" color="secondary">Carregando avaliações</MGText>
        ) : reviews.isError ? (
          <MGText variant="bodySmall" color="secondary">Não foi possível carregar as avaliações.</MGText>
        ) : reviews.data && reviews.data.length > 0 ? (
          <View style={{ gap: space[2] }}>
            {reviews.data.map(review => (
              <View key={review.id} style={{ gap: space[1], paddingTop: space[2], borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  <MGText variant="label" style={{ flex: 1 }}>{review.author_name?.trim() || 'Tutor'}</MGText>
                  <View accessible accessibilityLabel={`Nota ${review.rating} de 5`} style={{ flexDirection: 'row', gap: 2 }}>
                    {[1, 2, 3, 4, 5].map(star => (
                      <MGIcon key={star} name="star" size={14} color={star <= review.rating ? colors.text.primary : colors.border.control} fill={star <= review.rating ? colors.text.primary : 'none'} />
                    ))}
                  </View>
                </View>
                <MGText variant="bodySmall" color="secondary">{`Nota ${review.rating} de 5`}</MGText>
                {review.comment?.trim() ? <MGText variant="body">{review.comment}</MGText> : null}
              </View>
            ))}
          </View>
        ) : (
          <MGText variant="body" color="secondary">Nenhuma avaliação publicada.</MGText>
        )}
      </Section>

      <Section icon="paw-print" title="Regras de atendimento">
        <MGText variant="body" color={description ? 'primary' : 'secondary'}>
          {description ?? 'Este profissional ainda não publicou regras de atendimento.'}
        </MGText>
      </Section>

      <Section icon="map-pin" title="Área de atendimento">
        {profile.area ? (
          <PublicAreaSummary area={profile.area} backgroundColor={colors.surface.band} />
        ) : (
          <MGText variant="body" color="secondary">Área de atendimento ainda não informada.</MGText>
        )}
        {/* Plano 059: a taxa de deslocamento aparece antes do pedido. */}
        {travelFeeLabel ? (
          <MGText
            testID="public-profile-travel-fee"
            variant="bodySmall"
            color="secondary"
            accessibilityLabel={travelFeeLabel}
            style={{ marginTop: space[2], fontFamily: fonts.italic, fontWeight: 'normal' }}
          >
            {travelFeeLabel}
          </MGText>
        ) : null}
      </Section>

      <Section icon="scissors" title="Serviços disponíveis">
        {services.length === 0 ? (
          <MGEmptyState
            title="Nenhum serviço disponível"
            description="Este profissional não tem serviços ativos para agendar."
          />
        ) : mode === 'booking' ? (
          <>
            <View accessibilityRole="radiogroup" accessibilityLabel="Serviços disponíveis">
              {services.map(service => (
                <ServiceOption
                  key={service.id}
                  service={service}
                  selected={service.id === selectedServiceId}
                  onSelect={onSelectService}
                />
              ))}
            </View>
            {!selectedServiceId ? (
              <MGText variant="caption" color="secondary" style={{ marginTop: space[1] }}>
                Selecione um serviço para continuar.
              </MGText>
            ) : null}
          </>
        ) : (
          <View style={{ gap: space[2] }}>
            {services.map(service => (
              <View
                key={service.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: space[2],
                  minHeight: 48,
                  paddingHorizontal: space[3],
                  paddingVertical: space[2],
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border.subtle,
                  backgroundColor: colors.surface.default,
                }}
              >
                <ServiceName service={service} />
                <ServicePrices service={service} />
              </View>
            ))}
          </View>
        )}
      </Section>

      <Section icon="clock-3" title="Horários de atendimento">
        {days.length === 0 ? (
          <MGText variant="body" color="secondary">Nenhum dia de atendimento publicado.</MGText>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {days.map(day => (
              <ScheduleDay key={day.weekday} day={day} />
            ))}
          </View>
        )}
      </Section>

      <Section icon="image" title="Fotos / Galeria">
        <ProfileGallery
          photoIds={(profile.gallery ?? []).map(photo => photo.id)}
          emptyTitle="Nenhuma foto publicada."
        />
      </Section>
      {mode === 'preview' ? (
        <MGCard>
          <View style={{ gap: space[2] }}>
            <MGText variant="title">Seu perfil na busca</MGText>
            <MGText variant="bodySmall" color="secondary">Confira como seus serviços, horários e fotos aparecem para o tutor.</MGText>
          </View>
        </MGCard>
      ) : null}
    </View>
  )
}

function Section({ icon, title, children }: {
  icon: 'paw-print' | 'map-pin' | 'scissors' | 'clock-3' | 'calendar-days' | 'image' | 'star'
  title: string
  children: ReactNode
}) {
  const { colors, space } = useMGTheme()
  return (
    <MGCard>
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        {/* v1.1 (D-05): ícone de seção em text.primary; o rosa fica no CTA. */}
        <MGIcon name={icon} size={20} color={colors.text.primary} />
        <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>{title}</MGText>
      </View>
      {children}
    </View>
    </MGCard>
  )
}

function ScheduleDay({ day }: { day: PublicProfileScheduleDay }) {
  const { colors, space, radius } = useMGTheme()
  return (
    <View
      accessible
      accessibilityLabel={`${weekdayLabel(day.weekday)}, ${scheduleText(day)}`}
      style={{
        minWidth: 84,
        paddingHorizontal: space[2],
        paddingVertical: space[1],
        borderRadius: radius.md,
        backgroundColor: colors.surface.band,
        gap: 2,
      }}
    >
      <MGText variant="label">{weekdayLabel(day.weekday)}</MGText>
      <MGText variant="caption">{scheduleText(day)}</MGText>
    </View>
  )
}

function ServiceName({ service, selected = false }: { service: PublicProfileService, selected?: boolean }) {
  const { fonts } = useMGTheme()
  const only = onlySpeciesLabel(service)
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <MGText variant="title" style={{ fontFamily: selected ? fonts.extrabold : fonts.semibold, fontWeight: 'normal' }}>{service.name}</MGText>
      {only ? <MGText variant="caption" color="secondary">{only}</MGText> : null}
    </View>
  )
}

/** Plano 074: uma linha por espécie, porque a busca de gato mostra um preço diferente do de cão. */
function ServicePrices({ service }: { service: PublicProfileService }) {
  const { fonts } = useMGTheme()
  return (
    <View style={{ alignItems: 'flex-end', maxWidth: '64%' }}>
      {servicePriceLines(service).map(line => (
        <MGText key={line} variant="bodySmall" color="support" style={{ fontFamily: fonts.bold, fontWeight: 'normal', textAlign: 'right' }}>{line}</MGText>
      ))}
    </View>
  )
}

function ServiceOption({ service, selected, onSelect }: {
  service: PublicProfileService
  selected: boolean
  onSelect?: (id: string) => void
}) {
  const { colors, space, radius } = useMGTheme()
  const price = [...servicePriceLines(service), onlySpeciesLabel(service)?.toLowerCase()].filter(Boolean).join(', ')
  const label = selected ? `${service.name}, selecionado, ${price}` : `${service.name}, ${price}`

  const border = selected ? 2 : 1
  // v1.1 (D-04): serviço escolhido com fundo branco, borda 2 px text.primary e texto 800; preço em teal.
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      onPress={() => onSelect?.(service.id)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 48,
        paddingHorizontal: space[3] - (border - 1),
        paddingVertical: space[2] - (border - 1),
        marginBottom: space[2],
        borderRadius: radius.md,
        borderWidth: border,
        borderColor: selected ? colors.text.primary : colors.border.subtle,
        backgroundColor: pressed && !selected ? colors.surface.canvas : colors.surface.default,
        gap: space[2],
      })}
    >
      {selected ? <MGIcon name="check" size={16} strokeWidth={3} color={colors.text.primary} /> : null}
      <ServiceName service={service} selected={selected} />
      <ServicePrices service={service} />
    </Pressable>
  )
}
