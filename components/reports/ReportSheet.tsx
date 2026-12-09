import { useEffect, useRef, useState } from 'react'
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import AuthNotice from '../auth/AuthNotice'
import { MGButton, MGChip, MGIcon, MGIconButton, MGSheetScrim, MGText, MGTextField } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useCreateReport } from '../../hooks/useReports'
import { pickPublicPhoto } from '../../screens/provider/publicProfilePhoto'
import type { ReportCategory, ReportTargetType } from '../../services/reports.service'
import type { PublicPhotoInput } from '../../types/provider.types'
import { getErrorMessage } from '../../utils/error'
import {
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABEL,
  REPORT_DESCRIPTION_MAX,
  REPORT_MAX_PHOTOS,
  reportDescriptionError,
  ReportContext,
} from './reportModel'

type Props = {
  visible: boolean
  context: ReportContext
  onClose: () => void
}

/**
 * Formulário de denúncia (067, AC-01, AC-02, AC-03): alvo, categoria, relato obrigatório e até
 * três fotos opcionais, no mesmo formato da galeria do perfil. Depois do envio, mostra só a
 * confirmação da equipe, sem prazo. A pessoa denunciada não é avisada.
 */
export default function ReportSheet({ visible, context, onClose }: Props) {
  const { colors, space, radius } = useMGTheme()
  const insets = useSafeAreaInsets()
  const mutation = useCreateReport()
  const scrollRef = useRef<ScrollView>(null)
  const [target, setTarget] = useState<ReportTargetType>(context.kind === 'booking' ? 'booking' : 'account')
  const [category, setCategory] = useState<ReportCategory | null>(null)
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState<PublicPhotoInput[]>([])
  const [touched, setTouched] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [sentMessage, setSentMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return
    setTarget(context.kind === 'booking' ? 'booking' : 'account')
    setCategory(null)
    setDescription('')
    setPhotos([])
    setTouched(false)
    setPhotoError(null)
    setSentMessage(null)
    mutation.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  const busy = mutation.isPending
  const categoryError = touched && !category ? 'Escolha a categoria da denúncia.' : null
  const descriptionError = touched ? reportDescriptionError(description) : null
  const counterpart = context.kind === 'booking' ? context.counterpartName : context.providerName
  const title = context.kind === 'provider' ? 'Denunciar profissional'
    : target === 'account' ? 'Denunciar conta' : 'Denunciar atendimento'

  const close = () => { if (!busy) onClose() }

  const addPhoto = async () => {
    setPhotoError(null)
    try {
      const photo = await pickPublicPhoto()
      if (photo) setPhotos(current => [...current, photo].slice(0, REPORT_MAX_PHOTOS))
    } catch (error) {
      setPhotoError(getErrorMessage(error))
    }
  }

  const submit = () => {
    setTouched(true)
    if (busy) return
    if (!category || reportDescriptionError(description)) {
      // Os erros ficam no alto do formulário: volta para eles em telas baixas.
      scrollRef.current?.scrollTo({ y: 0, animated: true })
      return
    }
    mutation.mutate({
      target_type: target,
      ...(context.kind === 'booking' ? { booking_id: context.bookingId } : { provider_id: context.providerId }),
      category,
      description: description.trim(),
      photos,
    }, {
      onSuccess: result => setSentMessage(result.message),
    })
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.host}>
        <MGSheetScrim visible={visible} />
        <Pressable accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={close} />
        <View
          testID="report-sheet"
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          aria-label={title}
          style={[styles.sheet, { backgroundColor: colors.surface.default, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }]}
        >
          <View style={[styles.center, { paddingTop: space[2] }]}>
            <View style={{ width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.border.subtle }} />
          </View>
          <View style={[styles.row, { gap: space[2], paddingLeft: space[4], paddingRight: space[2], paddingTop: space[2] }]}>
            <MGText variant="subheading" accessibilityRole="header" style={styles.flex}>{sentMessage ? 'Denúncia enviada' : title}</MGText>
            <MGIconButton
              testID="report-close"
              accessibilityLabel="Fechar"
              icon={<MGIcon name="x" size={20} color={colors.text.primary} />}
              onPress={close}
            />
          </View>

          {sentMessage ? (
            <View testID="report-sent" style={{ padding: space[4], paddingBottom: space[4] + insets.bottom, gap: space[4] }}>
              <View style={[styles.row, { gap: space[3], alignItems: 'flex-start' }]}>
                <View style={[styles.badge, { backgroundColor: colors.feedback.successSurface, borderRadius: radius.pill }]}>
                  <MGIcon name="shield-check" size={22} color={colors.feedback.success} />
                </View>
                <View style={[styles.flex, { gap: space[1] }]}>
                  <MGText variant="body" accessibilityRole="alert" testID="report-sent-message">{sentMessage}</MGText>
                  <MGText variant="bodySmall" color="secondary">{`${counterpart} não é avisado nem vê quem denunciou.`}</MGText>
                </View>
              </View>
              <MGButton testID="report-sent-close" label="Fechar" size="lg" onPress={onClose} />
            </View>
          ) : (
            <>
              <ScrollView ref={scrollRef} style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[2], gap: space[4] }}>
                <MGText variant="bodySmall" color="secondary">
                  {`Conte à equipe do Tio de Pet o que aconteceu. ${counterpart} não vê a denúncia nem quem denunciou.`}
                </MGText>

                {context.kind === 'booking' ? (
                  <View style={{ gap: space[2] }}>
                    <MGText variant="label" nativeID="report-target-label">O que você quer denunciar? *</MGText>
                    <View role="radiogroup" aria-labelledby="report-target-label" style={[styles.wrap, { columnGap: space[2] }]}>
                      <MGChip
                        testID="report-target-booking"
                        variant="choice"
                        accessibilityRole="radio"
                        label="Este atendimento"
                        selected={target === 'booking'}
                        disabled={busy}
                        onPress={() => setTarget('booking')}
                      />
                      <MGChip
                        testID="report-target-account"
                        variant="choice"
                        accessibilityRole="radio"
                        label={`A conta de ${context.counterpartName}`}
                        selected={target === 'account'}
                        disabled={busy}
                        onPress={() => setTarget('account')}
                      />
                    </View>
                  </View>
                ) : null}

                <View style={{ gap: space[2] }}>
                  <MGText variant="label" nativeID="report-category-label">Categoria *</MGText>
                  <View role="radiogroup" aria-labelledby="report-category-label" style={[styles.wrap, { columnGap: space[2] }]}>
                    {REPORT_CATEGORIES.map(option => (
                      <MGChip
                        key={option}
                        testID={`report-category-${option}`}
                        variant="choice"
                        accessibilityRole="radio"
                        label={REPORT_CATEGORY_LABEL[option].label}
                        selected={category === option}
                        invalid={Boolean(categoryError)}
                        disabled={busy}
                        onPress={() => setCategory(option)}
                      />
                    ))}
                  </View>
                  {categoryError ? (
                    <View style={[styles.row, { gap: space[1] }]}>
                      <MGIcon name="circle-alert" size={16} color={colors.feedback.error} />
                      <MGText variant="bodySmall" color="error" role="alert" style={styles.flex}>{categoryError}</MGText>
                    </View>
                  ) : category ? (
                    <MGText testID="report-category-hint" variant="bodySmall" color="secondary">{REPORT_CATEGORY_LABEL[category].hint}</MGText>
                  ) : null}
                  {category === 'mistreatment' ? (
                    <AuthNotice tone="info" testID="report-mistreatment-notice">
                      Maus-tratos a animais são crime. Se o animal estiver em risco agora, ligue também para a polícia (190).
                    </AuthNotice>
                  ) : null}
                </View>

                <View style={{ gap: space[1] }}>
                  <MGTextField
                    testID="report-description"
                    label="O que aconteceu"
                    required
                    placeholder="Descreva o que você viu, quando e onde."
                    helperText={descriptionError ? undefined : 'Escreva com suas palavras. Depois de enviado, o relato não pode ser editado.'}
                    error={descriptionError ?? undefined}
                    value={description}
                    maxLength={REPORT_DESCRIPTION_MAX}
                    multiline
                    numberOfLines={5}
                    textAlignVertical="top"
                    style={{ minHeight: 120, paddingTop: space[2] }}
                    editable={!busy}
                    onChangeText={setDescription}
                    onBlur={() => { if (description) setTouched(true) }}
                  />
                  <MGText variant="caption" color="secondary" style={styles.counter}>{`${description.length}/${REPORT_DESCRIPTION_MAX}`}</MGText>
                </View>

                <View style={{ gap: space[2] }}>
                  <MGText variant="label">Fotos (opcional)</MGText>
                  <MGText variant="bodySmall" color="secondary">{`Até ${REPORT_MAX_PHOTOS} fotos JPG ou PNG, com até 10 MB cada. Só a equipe vê.`}</MGText>
                  {photos.length ? (
                    <View role="list" aria-label="Fotos anexadas" style={[styles.wrap, { gap: space[2] }]}>
                      {photos.map((photo, index) => (
                        <View key={`${photo.name}-${index}`} role="listitem" testID={`report-photo-${index}`} style={[styles.thumb, { borderRadius: radius.md, borderColor: colors.border.subtle }]}>
                          <Image
                            source={{ uri: `data:${photo.mime_type};base64,${photo.base64}` }}
                            style={[styles.thumbImage, { borderRadius: radius.md }]}
                            accessibilityLabel={`Foto ${index + 1}: ${photo.name}`}
                          />
                          <MGIconButton
                            testID={`report-photo-remove-${index}`}
                            accessibilityLabel={`Remover foto ${index + 1}`}
                            icon={<MGIcon name="trash-2" size={18} color={colors.feedback.error} />}
                            disabled={busy}
                            onPress={() => setPhotos(current => current.filter((_, position) => position !== index))}
                            style={[styles.thumbRemove, { backgroundColor: colors.surface.default, borderRadius: radius.pill }]}
                          />
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {photos.length < REPORT_MAX_PHOTOS ? (
                    <MGButton
                      testID="report-add-photo"
                      label={photos.length ? 'Adicionar outra foto' : 'Adicionar foto'}
                      variant="secondary"
                      fullWidth={false}
                      disabled={busy}
                      iconLeft={<MGIcon name="camera" size={18} color={colors.action.link} />}
                      onPress={() => { void addPhoto() }}
                    />
                  ) : null}
                  {photoError ? <MGText variant="bodySmall" color="error" role="alert" testID="report-photo-error">{photoError}</MGText> : null}
                </View>

                {mutation.isError ? (
                  <AuthNotice tone="error" testID="report-error">{getErrorMessage(mutation.error)}</AuthNotice>
                ) : null}
              </ScrollView>
              <View style={{ padding: space[4], paddingBottom: space[4] + insets.bottom }}>
                <MGButton
                  testID="report-submit"
                  label="Enviar denúncia"
                  size="lg"
                  loading={busy}
                  disabled={busy}
                  onPress={submit}
                />
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  host: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '92%', width: '100%', maxWidth: 560, overflow: 'hidden' },
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  scroll: { flexShrink: 1 },
  counter: { alignSelf: 'flex-end' },
  badge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 88, height: 88, borderWidth: 1 },
  thumbImage: { width: '100%', height: '100%' },
  thumbRemove: { position: 'absolute', top: 2, right: 2 },
})
