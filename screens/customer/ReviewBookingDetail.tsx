import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { BookingsStackParamList } from '../../navigation/types'
import { useGetReviewById } from '../../hooks/useReviews'
import ScreenContainer from '../../components/shared/ScreenContainer'
import ScreenHeader from '../../components/shared/ScreenHeader'
import StarRating from '../../components/shared/StarRating'
import { MGAvatar, MGCard, MGErrorState, MGIcon, MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts, space } from '../../constants/theme'

type ReviewDetailNavigationProp = StackNavigationProp<BookingsStackParamList, 'ReviewDetail'>
type ReviewDetailRouteProp = RouteProp<BookingsStackParamList, 'ReviewDetail'>

type Props = {
  navigation: ReviewDetailNavigationProp
  route: ReviewDetailRouteProp
}

function formatDate(value?: string | Date) {
  if (!value) return '—'
  const date = new Date(value)
  if (isNaN(date.getTime())) return String(value)
  return date.toLocaleString('pt-BR', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const ReviewBookingDetail = ({ navigation, route }: Props) => {
  const { colors } = useMGTheme()
  const { reviewId, providerName } = route.params
  const { data, isLoading, isError, refetch } = useGetReviewById(reviewId)

  return (
    <ScreenContainer>
      <ScreenHeader
        title='Sua avaliação'
        description='O que você registrou neste atendimento'
        showBackButton
        onBack={() => navigation.goBack()}
      />

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator accessibilityLabel="Carregando avaliação" size='large' color={colors.action.primary} />
          <MGText variant="body" color="secondary" style={styles.stateText}>Carregando sua avaliação...</MGText>
        </View>
      ) : isError || !data ? (
        <View style={styles.centered}>
          <MGErrorState message="Não foi possível carregar esta avaliação." onRetry={() => { void refetch() }} />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* v1.1 (quadro T-ReviewDetail): profissional, estrelas com "N de 5", comentário e data. */}
          <MGCard style={styles.card}>
            {providerName ? (
              <View style={styles.headerRow}>
                <MGAvatar name={providerName} tone='teal' size={44} />
                <MGText variant="title" style={{ flex: 1, fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{providerName}</MGText>
              </View>
            ) : null}
            <View style={styles.ratingSection} accessible accessibilityLabel={`Nota ${data.rating} de 5`}>
              <StarRating rating={data.rating} size={24} readOnly />
              <MGText variant="label" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{data.rating} de 5</MGText>
            </View>

            {data.comment ? (
              <MGText variant="body">{data.comment}</MGText>
            ) : (
              <MGText variant="body" color="secondary">Nenhum comentário foi deixado.</MGText>
            )}

            <View style={styles.dateRow}>
              <MGIcon name="calendar-days" size={14} color={colors.text.secondary} />
              <MGText variant="caption" color="secondary" style={{ flex: 1 }}>
                Avaliado em {formatDate(data.created_at)}
              </MGText>
            </View>
          </MGCard>
        </ScrollView>
      )}
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: space[3],
    paddingBottom: space[6],
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    paddingHorizontal: space[5],
  },
  stateText: {
    textAlign: 'center',
  },
  card: {
    gap: space[3],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  ratingSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  dateRow: {
    flexDirection: 'row',
    gap: space[2],
    alignItems: 'center',
  },
})

export default ReviewBookingDetail
