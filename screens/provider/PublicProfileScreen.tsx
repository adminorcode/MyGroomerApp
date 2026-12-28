import { ReactNode, useCallback, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { useFocusEffect } from '@react-navigation/native'
import {
  MGButton,
  MGCard,
  MGEmptyState,
  MGErrorState,
  MGIcon,
  MGIconName,
  MGScreen,
  MGText,
  MGTextField,
} from '../../design-system/components'
import { GroomerProfileHeader } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import ProfileGallery from '../../components/groomer/ProfileGallery'
import ScreenHeader from '../../components/shared/ScreenHeader'
import VerificationStatusCard from '../../components/provider/VerificationStatusCard'
import {
  useAddOwnGalleryPhoto,
  useGetOwnPublicProfile,
  useRemoveOwnGalleryPhoto,
  useRemoveOwnPublicPhoto,
  useSaveOwnPublicDescription,
  useSaveOwnPublicPhoto,
} from '../../hooks/useProviders'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { ProfileStackParamList } from '../../navigation/types'
import { getErrorMessage } from '../../utils/error'
import { onlySpeciesLabel, servicePriceLines } from '../../utils/serviceSpecies'
import { profileRatingLabel, scheduleDays, scheduleText, weekdayLabel } from '../../utils/publicProfile'
import PublicAreaSummary from '../../components/groomer/PublicAreaSummary'
import { MAX_GALLERY_PHOTOS, MAX_PUBLIC_PHOTO_BYTES, pickPublicPhoto } from './publicProfilePhoto'
import { PublicProfileScheduleDay } from '../../types/provider.types'

const DESCRIPTION_LIMIT = 1000

type Props = {
  navigation: StackNavigationProp<ProfileStackParamList, 'PublicProfile'>
}

export default function PublicProfileScreen({ navigation }: Props) {
  const { colors, space, radius, fonts } = useMGTheme()
  const profileQuery = useGetOwnPublicProfile()
  const profile = profileQuery.data
  const saveDescription = useSaveOwnPublicDescription()
  const savePhoto = useSaveOwnPublicPhoto()
  const removePhoto = useRemoveOwnPublicPhoto()
  const addGalleryPhoto = useAddOwnGalleryPhoto()
  const removeGalleryPhoto = useRemoveOwnGalleryPhoto()

  const [editingDescription, setEditingDescription] = useState(false)
  const [descriptionDraft, setDescriptionDraft] = useState('')
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [editingPhoto, setEditingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [galleryError, setGalleryError] = useState<string | null>(null)
  const [removingPhotoId, setRemovingPhotoId] = useState<string | null>(null)

  const refetchRef = useRef(profileQuery.refetch)
  refetchRef.current = profileQuery.refetch

  useFocusEffect(
    useCallback(() => {
      void refetchRef.current()
    }, []),
  )

  const headerPhoto = useAuthorizedImage(profile?.photo_id ? `/providers/public-photo/${profile.provider_id}` : null)
  const photoUri = headerPhoto ?? profile?.photo_url ?? null
  const loading = profileQuery.isLoading || (profileQuery.isFetching && !profile)
  const waitingPhoto = savePhoto.isPending || removePhoto.isPending
  const waitingGallery = addGalleryPhoto.isPending

  const startDescription = () => {
    setDescriptionDraft(profile?.attendance_rules ?? '')
    setDescriptionError(null)
    setEditingDescription(true)
  }

  const publishDescription = async () => {
    if (saveDescription.isPending) return
    setDescriptionError(null)
    try {
      await saveDescription.mutateAsync(descriptionDraft.trim())
      setEditingDescription(false)
    } catch (error) {
      setDescriptionError(getErrorMessage(error))
    }
  }

  const choosePhoto = async () => {
    setPhotoError(null)
    try {
      const photo = await pickPublicPhoto()
      if (!photo) return
      await savePhoto.mutateAsync(photo)
      setEditingPhoto(false)
    } catch (error) {
      setPhotoError(getErrorMessage(error))
    }
  }

  const clearPhoto = async () => {
    setPhotoError(null)
    try {
      await removePhoto.mutateAsync()
      setEditingPhoto(false)
    } catch (error) {
      setPhotoError(getErrorMessage(error))
    }
  }

  const addPhotos = async () => {
    setGalleryError(null)
    try {
      const photo = await pickPublicPhoto()
      if (!photo) return
      await addGalleryPhoto.mutateAsync(photo)
    } catch (error) {
      setGalleryError(getErrorMessage(error))
    }
  }

  const removeGallery = async (photoId: string) => {
    setGalleryError(null)
    setRemovingPhotoId(photoId)
    try {
      await removeGalleryPhoto.mutateAsync(photoId)
    } catch (error) {
      setGalleryError(getErrorMessage(error))
    } finally {
      setRemovingPhotoId(null)
    }
  }

  return (
    <MGScreen safeArea={false} scrollable>
      <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        <ScreenHeader title="Perfil público" description="É isso que o tutor vê na busca." showBackButton onBack={() => navigation.goBack()} />

      {loading ? (
        <View style={{ alignItems: 'center', justifyContent: 'center', gap: space[3], paddingVertical: space[10] }} accessibilityLabel="Carregando perfil">
          <ActivityIndicator size="large" color={colors.action.link} />
          <MGText variant="body">Carregando perfil</MGText>
        </View>
      ) : profileQuery.isError || !profile ? (
        <MGErrorState
          message={getErrorMessage(profileQuery.error) || 'Não foi possível carregar este perfil.'}
          onRetry={() => { void profileQuery.refetch() }}
        />
      ) : (
        <View style={{ gap: space[5], paddingBottom: space[6] }}>
          <View
            style={{
              gap: space[3],
              padding: space[4],
              borderRadius: radius.lg,
              backgroundColor: colors.surface.band,
              overflow: 'hidden',
            }}
          >
            <GroomerProfileHeader
              name={profile.name}
              photoUrl={photoUri}
              verified={profile.is_verified === true}
              ratingLabel={profileRatingLabel(profile.average_rating, profile.review_count)}
              specialties={profile.services.map(service => service.name)}
            />
            {/* Canvas G-PublicProfile: as duas ações lado a lado dentro do bloco do cabeçalho. */}
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MGButton
                  label="Trocar foto"
                  accessibilityLabel="Editar foto"
                  variant="secondary"
                  onPress={() => setEditingPhoto((current) => !current)}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MGButton
                  label="Ver como tutor"
                  accessibilityLabel="Visualizar como tutor"
                  onPress={() => navigation.navigate('PublicProfilePreview')}
                />
              </View>
            </View>
          </View>
          {/* Plano 058, AC-02: situação da validação no perfil público editável. */}
          <VerificationStatusCard />
          {editingPhoto ? (
          <View style={{ gap: space[2] }}>
            {editingPhoto ? (
              <MGCard>
                <View style={{ gap: space[2] }}>
                  <MGText variant="bodySmall" color="secondary">
                    A foto redonda aparece no cabeçalho do perfil público. JPG ou PNG, até 10 MB.
                  </MGText>
                  <MGButton
                    label="Escolher foto"
                    variant="secondary"
                    onPress={() => { void choosePhoto() }}
                    loading={savePhoto.isPending}
                    disabled={waitingPhoto}
                  />
                  {profile.photo_id ? (
                    <MGButton
                      label="Remover foto"
                      variant="destructive"
                      onPress={() => { void clearPhoto() }}
                      loading={removePhoto.isPending}
                      disabled={waitingPhoto}
                    />
                  ) : null}
                  {photoError ? (
                    <MGText variant="bodySmall" color="error" accessibilityRole="alert">{photoError}</MGText>
                  ) : null}
                  <MGButton
                    label="Cancelar"
                    variant="tertiary"
                    onPress={() => {
                      setEditingPhoto(false)
                      setPhotoError(null)
                    }}
                    disabled={waitingPhoto}
                  />
                </View>
              </MGCard>
            ) : null}
          </View>
          ) : null}

          <Section
            icon="paw-print"
            title="Descrição"
            actionLabel={editingDescription ? undefined : 'Editar descrição'}
            onAction={editingDescription ? undefined : startDescription}
          >
            {editingDescription ? (
              <View style={{ gap: space[2] }}>
                <MGTextField
                  label="Sua descrição"
                  value={descriptionDraft}
                  onChangeText={setDescriptionDraft}
                  multiline
                  numberOfLines={5}
                  maxLength={DESCRIPTION_LIMIT}
                  textAlignVertical="top"
                  style={{ minHeight: 132, paddingTop: space[3] }}
                  helperText={`${descriptionDraft.length}/${DESCRIPTION_LIMIT} caracteres`}
                />
                {descriptionError ? (
                  <MGText variant="bodySmall" color="error" accessibilityRole="alert">{descriptionError}</MGText>
                ) : null}
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <View style={{ flex: 1 }}>
                    <MGButton
                      label="Cancelar"
                      variant="secondary"
                      onPress={() => {
                        setEditingDescription(false)
                        setDescriptionError(null)
                      }}
                      disabled={saveDescription.isPending}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <MGButton
                      label="Salvar"
                      onPress={() => { void publishDescription() }}
                      loading={saveDescription.isPending}
                    />
                  </View>
                </View>
              </View>
            ) : (
              <MGText variant="body" color={profile.attendance_rules?.trim() ? 'primary' : 'secondary'}>
                {profile.attendance_rules?.trim() ? profile.attendance_rules : 'Ainda não há descrição profissional.'}
              </MGText>
            )}
          </Section>

          <Section
            icon="map-pin"
            title="Área de atendimento"
            actionLabel="Editar área"
            onAction={() => navigation.navigate('ServiceLocation', { origin: 'profile' })}
          >
            {profile.area ? (
              <PublicAreaSummary area={profile.area} backgroundColor={colors.surface.supportSubtle} titleColor={colors.support.strong} />
            ) : (
              <MGText variant="body" color="secondary">Área de atendimento ainda não informada.</MGText>
            )}
          </Section>

          <Section
            icon="scissors"
            title="Serviços e preços"
            actionLabel="Editar serviços"
            onAction={() => navigation.navigate('ServiceMenu', { origin: 'profile' })}
          >
            {profile.services.length === 0 ? (
              <MGEmptyState
                title="Nenhum serviço ativo"
                description="Ative um serviço para aparecer na busca do tutor."
              />
            ) : (
              <View style={{ gap: space[2] }}>
                {profile.services.map(service => (
                  <View key={service.id} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[2] }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <MGText variant="label">{service.name}</MGText>
                      {onlySpeciesLabel(service) ? <MGText variant="caption" color="secondary">{onlySpeciesLabel(service)}</MGText> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', maxWidth: '64%' }}>
                      {servicePriceLines(service).map(line => (
                        <MGText key={line} variant="body" style={{ fontFamily: fonts.display, color: colors.support.strong, fontVariant: ['tabular-nums'], textAlign: 'right' }}>{line}</MGText>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Section>

          <Section
            icon="clock-3"
            title="Horários de atendimento"
            actionLabel="Editar horários"
            onAction={() => navigation.navigate('WeeklyAvailability', { origin: 'profile' })}
          >
            {scheduleDays(profile.schedule).length === 0 ? (
              <MGText variant="body" color="secondary">Nenhum dia de atendimento configurado.</MGText>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {scheduleDays(profile.schedule).map(day => (
                  <ScheduleDay key={day.weekday} day={day} />
                ))}
              </View>
            )}
          </Section>

          <Section icon="image" title="Fotos / Galeria">
            <ProfileGallery
              photoIds={(profile.gallery ?? []).map(photo => photo.id)}
              canAdd={profile.gallery?.length !== MAX_GALLERY_PHOTOS}
              addLabel="Adicionar fotos"
              adding={waitingGallery}
              onAdd={() => { void addPhotos() }}
              onRemove={(photoId) => { void removeGallery(photoId) }}
              removingId={removingPhotoId}
              emptyTitle="Nenhuma foto na galeria."
              emptyDescription={`Até ${MAX_GALLERY_PHOTOS} fotos, ${Math.round(MAX_PUBLIC_PHOTO_BYTES / (1024 * 1024))} MB cada.`}
            />
            {galleryError ? (
              <MGText variant="bodySmall" color="error" accessibilityRole="alert">{galleryError}</MGText>
            ) : null}
          </Section>
        </View>
      )}
      </View>
    </MGScreen>
  )
}

function Section({ title, actionLabel, onAction, children }: {
  icon?: MGIconName
  title: string
  actionLabel?: string
  onAction?: () => void
  children: ReactNode
}) {
  const { colors, space, radius } = useMGTheme()
  return (
    <View style={{ gap: space[2], padding: space[4], borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.subtle, backgroundColor: colors.surface.default }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1, minWidth: 0 }}>{title}</MGText>
        {actionLabel && onAction ? (
          <MGButton
            label="Editar"
            accessibilityLabel={actionLabel}
            variant="tertiary"
            size="sm"
            fullWidth={false}
            iconLeft={<MGIcon name="pencil" size={16} color={colors.action.link} />}
            onPress={onAction}
          />
        ) : null}
      </View>
      {children}
    </View>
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
      <MGText variant="caption" color="secondary">{scheduleText(day)}</MGText>
    </View>
  )
}
