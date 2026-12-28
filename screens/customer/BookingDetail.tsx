import { AppAlert } from '../../utils/alert'
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import ScreenContainer from '../../components/shared/ScreenContainer'
import ScreenHeader from '../../components/shared/ScreenHeader'
import { CompositeNavigationProp } from '@react-navigation/native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { BookingsStackParamList, RootParamList } from '../../navigation/types'
import { useChangeBookingStatus, useGetBookingById } from '../../hooks/useBooking'
import { petSizeLabel, petSpeciesLabel } from '../../types/pet.types'
import { MGAvatar, MGButton, MGCard, MGErrorState, MGIcon, MGText } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { radius, space } from '../../design-system/tokens'
import BookingStatusBadge from '../../design-system/patterns/BookingStatusBadge'
import PriceBreakdown from '../../design-system/patterns/PriceBreakdown'
import { bookingTravelFee } from '../../utils/travelFee'
import { BookingStatus } from '../../types/booking.types'
import { formatDateTime } from '../../utils/formatDate'
import { useCreateConversation } from '../../hooks/useConversations'
import { useRuntime } from '../../context/RuntimeContext'
import { getErrorMessage } from '../../utils/error'
import { formatMoney } from '../../utils/formatMoney'
import ReportAction from '../../components/reports/ReportAction'

type BookingDetailNavigationProp = CompositeNavigationProp<
    StackNavigationProp<BookingsStackParamList, 'BookingDetail'>,
    StackNavigationProp<RootParamList>
>
type BookingDetailRouteProp = RouteProp<BookingsStackParamList, 'BookingDetail'>

type Props = {
    navigation: BookingDetailNavigationProp,
    route: BookingDetailRouteProp
}

function InfoRow({ icon, label, value, first = false }: { icon: MGIconName, label: string, value: string, first?: boolean }) {
    const { colors } = useMGTheme()
    return (
        <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.infoRow, { borderTopWidth: first ? 0 : 1, borderTopColor: colors.border.subtle }]}>
            <View style={[styles.infoIcon, { backgroundColor: colors.surface.canvas }]}>
                <MGIcon name={icon} size={16} color={colors.text.primary} />
            </View>
            <View style={styles.flex}>
                <MGText variant="caption" color="secondary">{label}</MGText>
                <MGText variant="body">{value}</MGText>
            </View>
        </View>
    )
}

const BookingDetail = ({ navigation, route }: Props) => {
    const { bookingId } = route.params
    const { colors } = useMGTheme()
    const runtime = useRuntime()
    const { data, isLoading, isError, refetch } = useGetBookingById(bookingId)
    const {mutateAsync, isPending} = useChangeBookingStatus()
    const {mutateAsync: createConvo} = useCreateConversation()


    const cancellableStatuses = [
        BookingStatus.PENDING_PAYMENT,
        BookingStatus.PENDING_CONFIRMATION,
        BookingStatus.CONFIRMED,
    ]

    if(isLoading){
        return (
        <ScreenContainer>
            <ScreenHeader title="Detalhe do agendamento" showBackButton onBack={() => navigation.goBack()} />
            <View style={styles.centered}>
                <ActivityIndicator accessibilityLabel="Carregando agendamento" size="large" color={colors.action.primary} />
                <MGText>Carregando agendamento</MGText>
            </View>
        </ScreenContainer>
        )
    }

    if (isError || !data) {
        return (
            <ScreenContainer>
                <ScreenHeader title="Detalhe do agendamento" showBackButton onBack={() => navigation.goBack()} />
                <MGErrorState message="Não foi possível carregar este agendamento." onRetry={() => { void refetch() }} />
            </ScreenContainer>
        )
    }

    const canCancel = cancellableStatuses.includes(data.booking_status)
    const canReview = data.booking_status === BookingStatus.COMPLETED && !data.review_id
    const hasReview = data.booking_status === BookingStatus.COMPLETED && !!data.review_id
    const canMessageDuringVisit = data.booking_status === BookingStatus.IN_PROGRESS
        || data.booking_status === BookingStatus.EN_ROUTE

    const handleCancel = () => {
        AppAlert.alert(
            'Cancelar agendamento?',
            'Esta reserva não tem cobrança. Cancelar não gera estorno.',
            [
                { text: 'Manter agendamento', style: 'cancel' },
                { text: 'Cancelar agendamento', style: 'destructive', onPress: () => {
                    void mutateAsync({ bookingId, booking_status: BookingStatus.CANCELLED }).catch(error => AppAlert.alert('Não foi possível cancelar', getErrorMessage(error)))
                } },
            ]
        )
    }

    const handleMessage = async () => {
        try {
            const res = await createConvo({booking_id: data.id, provider_id:data.provider_user_id})
            const conversation = res.data
            navigation.navigate('Chat', { conversationId: conversation.id, otherName: data.provider_name, context: chatContext(data.service_name, data.scheduled_at) })
        } catch (error) {
            AppAlert.alert('Não foi possível abrir a conversa', getErrorMessage(error))
        }
    }

    return (
        <ScreenContainer>
            <ScreenHeader
                title='Detalhe do agendamento'
                description='Dados deste atendimento'
                showBackButton
                onBack={() => navigation.goBack()}
            />

            {(
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {/* v1.1 (quadro T-BookingDetail): serviço, status, profissional e valor num só cartão. */}
                    <MGCard style={styles.block}>
                        <View style={styles.titleRow}>
                            <MGText variant="subheading" style={styles.serviceName} accessibilityRole="header">
                                {data.service_name}
                            </MGText>
                            <BookingStatusBadge status={data.booking_status} />
                        </View>
                        <View style={styles.providerRow}>
                            <MGAvatar name={data.provider_name} tone="teal" size={24} />
                            <MGText variant="bodySmall" color="secondary" style={styles.flex}>
                                {`com ${data.provider_name}`}
                            </MGText>
                        </View>
                        {/* Plano 059: serviço, deslocamento e total gravados no pedido. */}
                        <View style={[styles.priceRow, { borderTopColor: colors.border.subtle }]}>
                            <PriceBreakdown
                                testID="booking-detail-price"
                                servicePrice={data.price}
                                fee={bookingTravelFee(data)}
                                total={data.total_price}
                            />
                        </View>
                    </MGCard>

                    <MGCard style={styles.block} padding={0}>
                        <InfoRow icon="calendar-days" label="Agendado" value={formatDateTime(data.scheduled_at)} first />
                        <InfoRow icon="map-pin" label="Local" value={data.customer_location} />
                        {data.pet_name ? (
                            <InfoRow
                                icon="paw-print"
                                label="Pet"
                                value={[
                                    data.pet_name,
                                    data.pet_species ? petSpeciesLabel(data.pet_species) : null,
                                    data.pet_size ? petSizeLabel(data.pet_size) : null,
                                    data.pet_age_years != null ? `${data.pet_age_years} anos` : null,
                                ].filter(Boolean).join(' · ')}
                            />
                        ) : null}
                        <InfoRow icon="file-text" label="Referência" value={`#${data.id.slice(0, 8).toUpperCase()}`} />
                        <InfoRow icon="clock-3" label="Solicitado em" value={formatDateTime(data.created_at)} />
                    </MGCard>

                    {/* Ações: secundárias lado a lado; cancelar em contorno de erro, largo, por último. */}
                    <View style={styles.actionContainer}>
                        <View style={styles.actionRow}>
                            {(canCancel || canReview || canMessageDuringVisit) ? (
                                <View style={styles.flex}>
                                    <MGButton
                                        label='Mensagem'
                                        variant='secondary'
                                        iconLeft={<MGIcon name="message-circle" size={18} color={colors.action.link} />}
                                        onPress={handleMessage}
                                    />
                                </View>
                            ) : null}
                            {canReview ? (
                                <View style={styles.flex}>
                                    <MGButton
                                        label='Avaliar'
                                        variant='secondary'
                                        iconLeft={<MGIcon name="star" size={18} color={colors.action.link} />}
                                        onPress={() => navigation.navigate('ReviewBooking', {
                                            bookingId,
                                            petSpecies: data.pet_species,
                                            serviceName: data.service_name,
                                            providerName: data.provider_name,
                                        })}
                                    />
                                </View>
                            ) : null}
                            {hasReview ? (
                                <View style={styles.flex}>
                                    <MGButton
                                        label='Ver avaliação'
                                        variant='secondary'
                                        iconLeft={<MGIcon name="star" size={18} color={colors.action.link} />}
                                        onPress={() => navigation.navigate('ReviewDetail', {
                                            reviewId: data.review_id!,
                                            providerName: data.provider_name,
                                        })}
                                    />
                                </View>
                            ) : null}
                        </View>
                        {canCancel ? (
                            <MGButton
                                label={isPending ? 'Cancelando...' : 'Cancelar'}
                                accessibilityLabel={isPending ? 'Cancelando...' : 'Cancelar'}
                                variant="destructive"
                                onPress={handleCancel}
                                disabled={isPending}
                            />
                        ) : null}
                        {/* 067: denunciar o atendimento ou o profissional. */}
                        <ReportAction context={{ kind: 'booking', bookingId, counterpartName: data.provider_name }} />
                    </View>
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
        paddingHorizontal: space[5],
        gap: space[2],
    },
    block: {
        marginBottom: space[3],
    },
    priceRow: {
        borderTopWidth: 1,
        marginTop: space[3],
        paddingTop: space[1],
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        marginHorizontal: space[4],
        paddingVertical: space[3],
    },
    infoIcon: {
        width: 36,
        height: 36,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionRow: {
        flexDirection: 'row',
        gap: space[3],
        width: '100%',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
    },
    serviceIcon: {
        width: 52,
        height: 52,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerText: {
        flex: 1,
        minWidth: 0,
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
    providerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        marginTop: space[1],
    },
    flex: {
        flex: 1,
    },
    actionContainer:{
        gap: space[3],
        width: '100%'
    }
})

export default BookingDetail

/** Contexto do cabeçalho do chat, como no quadro T-Chat: "Banho · sáb., 7/11". */
function chatContext(serviceName: string, scheduledAt: string) {
    const date = new Date(scheduledAt)
    if (isNaN(date.getTime())) return serviceName
    const day = date.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'America/Sao_Paulo' })
    return `${serviceName} · ${day}`
}
