import { AppAlert } from '../../utils/alert'
import { useState } from 'react'
import {
  View,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native'
import { useCreateReviews } from '../../hooks/useReviews'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { BookingsStackParamList } from '../../navigation/types'
import ScreenContainer from '../../components/shared/ScreenContainer'
import ScreenHeader from '../../components/shared/ScreenHeader'
import StarRating from '../../components/shared/StarRating'
import { MGButton, MGText, MGTextField } from '../../design-system/components'
import MGArtwork from '../../design-system/components/MGArtwork'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts, space } from '../../constants/theme'

type ReviewScreenNavigationProps = StackNavigationProp<BookingsStackParamList, 'ReviewBooking'>
type ReviewScreenRouteProps = RouteProp<BookingsStackParamList, 'ReviewBooking'>

type Props = {
  navigation: ReviewScreenNavigationProps
  route: ReviewScreenRouteProps
}

const RATING_WORDS = ['Ruim', 'Regular', 'Bom', 'Muito bom', 'Excelente']

const ReviewScreen = ({ navigation, route }: Props) => {
  const { colors, radius } = useMGTheme()
  const { bookingId, serviceName, providerName, petSpecies } = route.params
  const { mutateAsync, isPending } = useCreateReviews()

  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  // Mesmos textos dos alertas, visíveis na tela: o erro não depende de diálogo do sistema.
  const [formError, setFormError] = useState<string | null>(null)

  const contextText = serviceName
    ? `Como foi ${serviceName}${providerName ? ` com ${providerName}` : ''}?`
    : 'Como foi sua experiência?'

  const handleSubmit = async () => {
    setFormError(null)
    if (rating <= 0) {
      const message = 'Toque em pelo menos uma estrela para avaliar.'
      setFormError(message)
      AppAlert.alert('Nota obrigatória', message)
      return
    }
    if (!comment.trim()) {
      const message = 'Conte em poucas palavras como foi o atendimento.'
      setFormError(message)
      AppAlert.alert('Comentário obrigatório', message)
      return
    }

    try {
      await mutateAsync({ booking_id: bookingId, rating, comment: comment.trim() })
      navigation.goBack()
    } catch (error) {
      const message = 'Algo deu errado ao enviar a avaliação. Tente novamente.'
      setFormError(message)
      AppAlert.alert('Não foi possível enviar', message)
      console.error(error)
    }
  }

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScreenHeader
          title='Avaliar atendimento'
          description='Conte como foi para ajudar outros tutores'
          showBackButton
          onBack={() => navigation.goBack()}
        />

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps='handled'
        >
          {/* v1.1 (quadro T-ReviewBooking): mascote em círculo `surface.band`, pergunta em Nunito e estrelas. */}
          <View style={styles.ratingSection}>
            <View style={[styles.illustration, { backgroundColor: colors.surface.band, borderRadius: radius.pill }]}>
              <MGArtwork name={petSpecies === 'cat' ? 'kitten' : 'puppy'} width={104} height={104} />
            </View>
            <MGText variant="subheading" accessibilityRole="header" style={styles.ratingLabel}>{contextText}</MGText>
            <View style={styles.starsWrapper}>
              <StarRating rating={rating} onRatingChange={value => { setRating(value); setFormError(null) }} size={40} />
              <MGText variant="label" accessibilityLiveRegion="polite" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal', minHeight: 20 }}>
                {rating > 0 ? `${rating} de 5 · ${RATING_WORDS[rating - 1]}` : 'Toque nas estrelas para dar a nota'}
              </MGText>
            </View>
          </View>

          {/* Comment */}
          <MGTextField
            label="Sua avaliação"
            accessibilityLabel="Sua avaliação"
            value={comment}
            onChangeText={text => { setComment(text); setFormError(null) }}
            placeholder='Conte o que mais chamou atenção...'
            multiline
            numberOfLines={5}
            textAlignVertical='top'
            style={styles.input}
            helperText="Aparece no perfil do profissional."
          />
        </ScrollView>

        {/* Fora da rolagem: o erro fica sempre acima do CTA, com respiro, em qualquer posição de rolagem. */}
        {formError ? (
          <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={styles.formError}>{formError}</MGText>
        ) : null}

        <View style={[styles.footer, { borderTopColor: colors.border.subtle, backgroundColor: colors.surface.default }]}>
          <MGButton
            label='Enviar avaliação'
            size="lg"
            onPress={handleSubmit}
            loading={isPending}
            disabled={isPending}
          />
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: space[3],
    paddingBottom: space[5],
  },
  ratingSection: {
    alignItems: 'center',
    marginBottom: space[5],
    gap: space[4],
  },
  illustration: { width: 136, height: 136, alignItems: 'center', justifyContent: 'center' },
  ratingLabel: {
    textAlign: 'center',
  },
  starsWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  footer: {
    borderTopWidth: 1,
    marginHorizontal: -space[4],
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[4],
  },
  input: {
    minHeight: 120,
  },
  formError: {
    marginTop: space[2],
    marginBottom: space[3],
  },
})

export default ReviewScreen
