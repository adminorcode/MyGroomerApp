import { useState } from 'react'
import { View, ActivityIndicator, SectionList, StyleSheet, Pressable } from 'react-native'
import ScreenContainer from '../../components/shared/ScreenContainer'
import ScreenHeader from '../../components/shared/ScreenHeader'
import BrandBar from '../../components/shared/AppHeader'
import { BookingsStackParamList } from '../../navigation/types'
import { StackNavigationProp } from '@react-navigation/stack'
import { useGetBookings } from '../../hooks/useBooking'
import BookingStatusFilter from '../../components/shared/BookingStatusFilter'
import { Booking, BookingStatus } from '../../types/booking.types'
import { MGEmptyState, MGErrorState, MGIcon, MGText } from '../../design-system/components'
import { MGArtworkDuo } from '../../design-system/components/MGArtwork'
import BookingStatusBadge from '../../design-system/patterns/BookingStatusBadge'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { space } from '../../design-system/tokens'
import { formatDateTime } from '../../utils/formatDate'
import { formatMoney } from '../../utils/formatMoney'

type MyBookingsScreenNavigationProp = StackNavigationProp<BookingsStackParamList, 'MyBookings'>

type Props = {
    navigation: MyBookingsScreenNavigationProp
}

const CLOSED = new Set<BookingStatus>([BookingStatus.COMPLETED, BookingStatus.CANCELLED])

/** v1.1 (plano 056): "Próximos" e "Anteriores", mantendo a ordem da API dentro de cada grupo. */
function groupBookings(bookings: Booking[]) {
    const upcoming: Booking[] = []
    const previous: Booking[] = []
    for (const booking of bookings) {
        // Em aberto (aguardando, confirmado, a caminho, em andamento) fica em "Próximos"; concluído e cancelado, em "Anteriores".
        const past = CLOSED.has(booking.booking_status)
        ;(past ? previous : upcoming).push(booking)
    }
    return [
        ...(upcoming.length ? [{ title: 'Próximos', data: upcoming }] : []),
        ...(previous.length ? [{ title: 'Anteriores', data: previous }] : []),
    ]
}

export default function MyBookingsScreen({navigation}: Props) {
    const { colors } = useMGTheme()
    const [statusFilter, setStatusFilter] = useState<BookingStatus | undefined>(undefined)
    const {data:bookings, isLoading, isError, refetch} = useGetBookings(statusFilter)
    // Mesmo destino da busca do Início: aba Início, tela TutorSearch.
    const openSearch = () => (navigation.getParent() as unknown as { navigate: (name: string, params: object) => void } | undefined)
        ?.navigate('HomeTab', { screen: 'TutorSearch' })

  return (
    // Raiz da aba Agendamentos: barra de marca acima do conteúdo (some a partir de 768 px).
    <View style={[styles.root, { backgroundColor: colors.surface.canvas }]}>
    <BrandBar />
    <ScreenContainer>
        <ScreenHeader
        title='Meus agendamentos'
        description='Acompanhe e gerencie seus atendimentos'
        />

        <BookingStatusFilter selected={statusFilter} onSelect={setStatusFilter} />

        { isLoading ? (
            <View style={styles.centered}>
            <ActivityIndicator accessibilityLabel="Carregando agendamentos" size="large" color={colors.action.primary} />
            <MGText>Carregando agendamentos</MGText>
            </View>
        ) : isError ? (
            <View style={styles.centered}>
              <MGErrorState message="Não foi possível carregar os agendamentos." onRetry={() => { void refetch() }} />
            </View>
        ) : (
            <SectionList
            sections={groupBookings(bookings ?? [])}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            stickySectionHeadersEnabled={false}
            renderSectionHeader={({ section }) => (
                <MGText variant="caption" caps color="secondary" accessibilityRole="header" style={styles.sectionTitle}>
                    {section.title}
                </MGText>
            )}
            renderItem={({ item }) => (
                <BookingListCard
                    booking={item}
                    onPress={() => navigation.navigate('BookingDetail', { bookingId: item.id })}
                    onReview={() => navigation.navigate('ReviewBooking', {
                        bookingId: item.id,
                        petSpecies: item.pet_species,
                        serviceName: item.service_name,
                        providerName: item.provider_name,
                    })}
                />
            )}
            ListEmptyComponent={
                <View style={styles.empty}>
                    <MGEmptyState
                      illustration={statusFilter ? undefined : (
                        <View style={[styles.emptyArt, { backgroundColor: colors.surface.band }]}>
                            <MGArtworkDuo dog="puppy" cat="kitten" width={104} />
                        </View>
                      )}
                      title={statusFilter ? 'Nenhum agendamento' : 'Nenhum agendamento ainda'}
                      description={
                        statusFilter
                          ? 'Nenhum agendamento com este filtro'
                          : 'Quando você solicitar um atendimento, ele aparece aqui com o status.'
                      }
                      actionLabel={statusFilter ? undefined : 'Buscar profissionais'}
                      onAction={statusFilter ? undefined : openSearch}
                    />
                </View>
            }
            keyExtractor={(item) => item.id}
            />
        )}
    </ScreenContainer>
    </View>
  )
}

/** Cartão do agendamento: serviço e status, profissional e pet, data, local e valor; "Avaliar" nos concluídos sem nota. */
function BookingListCard({ booking, onPress, onReview }: { booking: Booking, onPress: () => void, onReview: () => void }) {
    const { colors, radius, fonts } = useMGTheme()
    const canReview = booking.booking_status === BookingStatus.COMPLETED && !booking.review_id
    const who = [`com ${booking.provider_name}`, booking.pet_name].filter(Boolean).join(' · ')

    return (
        <View style={[styles.card, { borderRadius: radius.lg, borderColor: colors.border.subtle, backgroundColor: colors.surface.default }]}>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${booking.service_name}, ${who}. ${formatDateTime(booking.scheduled_at)}. ${booking.customer_location}`}
                onPress={onPress}
                style={({ pressed }) => [styles.cardBody, { borderRadius: radius.lg, backgroundColor: pressed ? colors.surface.canvas : 'transparent' }]}
            >
                <View style={styles.titleRow}>
                    <MGText variant="title" numberOfLines={2} style={[styles.serviceName, { fontFamily: fonts.extrabold, fontWeight: 'normal' }]}>
                        {booking.service_name}
                    </MGText>
                    <BookingStatusBadge status={booking.booking_status} />
                </View>
                <MGText variant="bodySmall" color="secondary" numberOfLines={1}>{who}</MGText>
                <View style={styles.infoRow}>
                    <MGIcon name="calendar-days" size={16} color={colors.text.secondary} />
                    <MGText variant="bodySmall" numberOfLines={1} style={styles.flex}>
                        {formatDateTime(booking.scheduled_at)}
                    </MGText>
                </View>
                <View style={styles.infoRow}>
                    <MGIcon name="map-pin" size={16} color={colors.text.secondary} />
                    <MGText variant="bodySmall" numberOfLines={1} style={styles.flex}>
                        {booking.customer_location}
                    </MGText>
                    {/* Plano 059: o total gravado (serviço + deslocamento); sem taxa gravada, o serviço. */}
                    {booking.travel_fee_mode && booking.total_price == null ? (
                        <MGText variant="bodySmall" color="support" style={{ fontFamily: fonts.semibold }} accessibilityLabel="Total estimado: A combinar">
                            A combinar
                        </MGText>
                    ) : (booking.total_price ?? booking.price) != null ? (
                        <MGText
                            variant="subheading"
                            color="support"
                            style={{ fontFamily: fonts.display }}
                            accessibilityLabel={`${booking.travel_fee_mode ? 'Total estimado' : 'Valor estimado'}: ${formatMoney(booking.total_price ?? booking.price)}`}
                        >
                            {formatMoney(booking.total_price ?? booking.price)}
                        </MGText>
                    ) : null}
                </View>
            </Pressable>
            {canReview ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Avaliar atendimento: ${booking.service_name}`}
                    onPress={onReview}
                    style={({ pressed }) => [styles.reviewLink, { borderTopColor: colors.border.subtle, backgroundColor: pressed ? colors.surface.canvas : 'transparent' }]}
                >
                    <MGIcon name="star" size={16} color={colors.action.link} />
                    <MGText variant="label" color="link">Avaliar atendimento</MGText>
                </Pressable>
            ) : null}
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1, minHeight: 0 },
    list: {
      flex: 1,
    },
    listContent: {
      flexGrow: 1,
      gap: space[3],
      paddingBottom: space[6],
    },
    sectionTitle: {
      marginTop: space[2],
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: space[5],
      gap: space[2],
    },
    empty: {
      flex: 1,
      justifyContent: 'center',
    },
    emptyArt: {
      width: 120,
      height: 120,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
    },
    card: {
      borderWidth: 1,
      overflow: 'hidden',
    },
    cardBody: {
      padding: space[4],
      gap: space[1],
    },
    titleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space[2],
    },
    serviceName: {
      flex: 1,
      minWidth: 80,
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[2],
    },
    reviewLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[2],
      minHeight: 44,
      paddingHorizontal: space[4],
      borderTopWidth: 1,
    },
    flex: {
      flex: 1,
    },
  })
