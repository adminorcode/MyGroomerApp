import { View, ActivityIndicator, StyleSheet, Pressable, useWindowDimensions } from 'react-native'
import { useFetchCategories } from '../../hooks/useCategory'
import { useGetBookings } from '../../hooks/useBooking'
import { HomeStackParamList } from '../../navigation/types'
import { StackNavigationProp } from '@react-navigation/stack'
import { MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import { MGArtworkDuo } from '../../design-system/components/MGArtwork'
import BookingStatusBadge from '../../design-system/patterns/BookingStatusBadge'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import CategoryTile from '../../components/shared/CategoryTile'
import SectionHeader from '../../components/shared/SectionHeader'
import { useAuthStore } from '../../store/authStore'
import { Booking, BookingStatus } from '../../types/booking.types'
import { bookingClock, bookingDateKey, bookingDateLabel } from './bookingSlotsModel'

type HomeScreenNavigationProp = StackNavigationProp<HomeStackParamList, 'Home'>

type Props = {
  navigation: HomeScreenNavigationProp
}

const OPEN = new Set<BookingStatus>([
  BookingStatus.PENDING_PAYMENT,
  BookingStatus.PENDING_CONFIRMATION,
  BookingStatus.CONFIRMED,
  BookingStatus.EN_ROUTE,
  BookingStatus.IN_PROGRESS,
])

/** Próximo atendimento em aberto, o mais cedo a partir de agora. */
function nextBooking(bookings: Booking[] | undefined) {
  const now = Date.now()
  return (bookings ?? [])
    .filter(item => OPEN.has(item.booking_status) && new Date(item.scheduled_at).getTime() >= now)
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())[0]
}

/**
 * v1.1 (plano 056, quadro Tela-Home-v11): saudação, título display, campo de busca,
 * destaque teal com "Explorar", próximo atendimento e categorias.
 */
export default function HomeScreen({navigation}: Props) {
  const {data, isLoading, isError, refetch} = useFetchCategories()
  const bookings = useGetBookings()
  const { colors, space, radius, fonts } = useMGTheme()
  const { width } = useWindowDimensions()
  // Em 320 px o par encolhe para o texto do destaque não quebrar palavra.
  const artWidth = width < 360 ? 116 : 148
  const firstName = useAuthStore(state => state.user?.name?.trim().split(/\s+/)[0])
  const upcoming = nextBooking(bookings.data)
  const openSearch = () => navigation.navigate('TutorSearch')
  const openBooking = (bookingId: string) => (navigation.getParent() as unknown as { navigate: (name: string, params: object) => void } | undefined)
    ?.navigate('BookingsTab', { screen: 'BookingDetail', params: { bookingId } })

  return (
    <MGScreen brandBar scrollable contentStyle={{ paddingTop: space[2], gap: space[4] }}>
      <View style={{ gap: space[1] }}>
        {firstName ? <MGText variant="bodySmall" color="secondary">{`Olá, ${firstName}`}</MGText> : null}
        <MGText variant="display" accessibilityRole="header">Cuidado para o seu pet, sem sair de&nbsp;casa</MGText>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Buscar um serviço"
        onPress={openSearch}
        style={({ pressed }) => [
          styles.search,
          {
            backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
            borderColor: colors.border.control,
            borderRadius: radius.md,
            paddingHorizontal: space[3],
            gap: space[2],
          },
        ]}
      >
        <MGIcon name="search" size={20} color={colors.text.secondary} />
        <MGText variant="body" color="secondary" numberOfLines={1} style={styles.flex}>Buscar banho, tosa, hidratação…</MGText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Explorar profissionais"
        onPress={openSearch}
        style={({ pressed }) => [
          styles.hero,
          {
            backgroundColor: pressed ? colors.support.strong : colors.support.default,
            borderRadius: radius.lg,
            padding: space[4],
            gap: space[1.5],
          },
        ]}
      >
        <View style={[styles.heroCopy, { gap: space[1.5], paddingRight: artWidth - space[2] }]}>
          <MGText variant="subheading" color="inverse" style={{ fontFamily: fonts.display }}>Banho e tosa no conforto de&nbsp;casa</MGText>
          <MGText variant="bodySmall" color="inverse">Profissionais que atendem no seu endereço.</MGText>
          <View style={[styles.heroAction, { backgroundColor: colors.surface.default, borderRadius: space[2], paddingHorizontal: space[3], gap: space[1.5], marginTop: space[1] }]}>
            <MGText variant="label" style={{ color: colors.support.strong, fontFamily: fonts.bold, fontWeight: 'normal' }}>Explorar</MGText>
            <MGIcon name="arrow-right" size={16} color={colors.support.strong} />
          </View>
        </View>
        <View style={styles.heroArt} pointerEvents="none">
          <MGArtworkDuo dog="poodle" cat="fluffy-cat" width={artWidth} />
        </View>
      </Pressable>

      {upcoming ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Próximo atendimento: ${upcoming.service_name}${upcoming.pet_name ? ` · ${upcoming.pet_name}` : ''}`}
          onPress={() => openBooking(upcoming.id)}
          style={({ pressed }) => [{
            backgroundColor: pressed ? colors.surface.canvas : colors.surface.band,
            borderRadius: radius.lg,
            padding: space[4],
            gap: space[2],
          }]}
        >
          <View style={[styles.rowBetween, { gap: space[2] }]}>
            <MGText variant="caption" caps style={{ color: colors.focus.ring }}>Próximo atendimento</MGText>
            <BookingStatusBadge status={upcoming.booking_status} />
          </View>
          <MGText variant="title" style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 24 }}>
            {upcoming.service_name}{upcoming.pet_name ? ` · ${upcoming.pet_name}` : ''}
          </MGText>
          <View style={[styles.row, { gap: space[1.5] }]}>
            <MGIcon name="calendar-days" size={16} color={colors.text.primary} />
            <MGText variant="bodySmall" style={styles.flex} numberOfLines={2}>
              {`${bookingDateLabel(bookingDateKey(upcoming.scheduled_at), { weekday: 'short', day: 'numeric', month: 'short' })} · ${bookingClock(upcoming.scheduled_at)} · com ${upcoming.provider_name}`}
            </MGText>
          </View>
        </Pressable>
      ) : null}

      <View style={{ gap: space[2] }}>
        <SectionHeader title="Categorias" />
        {isLoading ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <ActivityIndicator accessibilityLabel="Carregando categorias" color={colors.action.primary} />
            <MGText variant="bodySmall" color="secondary">Carregando categorias</MGText>
          </View>
        ) : isError ? (
          <MGErrorState
            message="Não foi possível carregar as categorias."
            onRetry={() => refetch()}
          />
        ) : (
          <View style={[styles.categories, { gap: space[3] }]}>
            {data?.length ? data.map((item: { id: string, name: string }) => (
              <CategoryTile
                key={item.id}
                name={item.name}
                onPress={() => navigation.navigate('TutorSearch', { categoryId: item.id })}
              />
            )) : <MGEmptyState title="Nenhuma categoria" description="Os serviços disponíveis aparecerão aqui." />}
          </View>
        )}
      </View>
    </MGScreen>
  )
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderWidth: 1,
  },
  hero: {
    flexDirection: 'row',
    minHeight: 140,
    overflow: 'hidden',
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
  },
  heroAction: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 32,
  },
  heroArt: {
    position: 'absolute',
    right: 4,
    bottom: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  flex: {
    flex: 1,
  },
})
