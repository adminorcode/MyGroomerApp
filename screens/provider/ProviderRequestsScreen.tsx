import { useCallback, useRef, useState } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import { StackNavigationProp } from '@react-navigation/stack'
import { ProviderRequestsStackParamList } from '../../navigation/types'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import { RequestCard } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { RequestResponse, useProviderRequests, useRespondToRequest } from '../../hooks/useRequests'
import { RequestGroupFilter } from '../../types/request.types'
import { getErrorMessage } from '../../utils/error'
import RequestGroupTabs from './RequestGroupTabs'
import { EMPTY_COPY, pendingTodayHint, pendingTodayTitle, requestDateLabel } from './requestsModel'
import { scheduleWarningLines } from './scheduleWarnings'
import { areaNotice } from '../../utils/serviceArea'
import { bookingTravelFee } from '../../utils/travelFee'

type Props = {
  navigation: StackNavigationProp<ProviderRequestsStackParamList, 'ProviderRequests'>
}

export default function ProviderRequestsScreen({ navigation }: Props) {
  const { colors, space, radius, fonts } = useMGTheme()
  const [group, setGroup] = useState<RequestGroupFilter>('pending')
  const [actionError, setActionError] = useState<string | null>(null)
  const requests = useProviderRequests(group)
  const respond = useRespondToRequest()
  // A aba continua montada ao trocar de aba do rodapé: refaz a consulta cada vez que ela volta ao foco.
  const refetch = requests.refetch
  const firstFocus = useRef(true)
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) {
      firstFocus.current = false
      return
    }
    void refetch()
  }, [refetch]))
  const list = requests.data?.requests ?? []
  const loading = requests.isLoading || (requests.isFetching && !requests.data)
  // O aviso não depende da aba: mantém o último número enquanto a aba nova carrega.
  const lastCount = useRef<number | undefined>(undefined)
  if (requests.data) lastCount.current = requests.data.pending_today_count
  const pendingToday = requests.data?.pending_today_count ?? lastCount.current

  const answer = async (bookingId: string, response: RequestResponse) => {
    setActionError(null)
    try {
      await respond.mutateAsync({ bookingId, response })
    } catch (error) {
      setActionError(getErrorMessage(error))
    }
  }

  const changeGroup = (next: RequestGroupFilter) => {
    setActionError(null)
    setGroup(next)
  }

  const status = loading ? (
    <View accessibilityRole="progressbar" accessibilityLabel="Carregando solicitações" style={{ paddingVertical: space[10], alignItems: 'center', justifyContent: 'center', gap: space[2] }}>
      <ActivityIndicator size="large" color={colors.action.primary} />
      <MGText variant="bodySmall" color="secondary">Carregando solicitações</MGText>
    </View>
  ) : requests.isError && !requests.data ? (
    <MGErrorState message="Não foi possível carregar as solicitações." onRetry={() => { void requests.refetch() }} />
  ) : list.length === 0 ? (
    <MGEmptyState title="Nenhuma solicitação" description={EMPTY_COPY[group]} />
  ) : null

  return (
    <MGScreen brandBar>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingTop: space[2], paddingBottom: space[6] }}
        showsVerticalScrollIndicator={false}
      >
        <MGText variant="heading" accessibilityRole="header" style={{ marginBottom: space[2] }}>Solicitações recebidas</MGText>
        <View style={{ marginBottom: space[2] }}>
          <RequestGroupTabs value={group} onChange={changeGroup} />
        </View>

        {pendingToday !== undefined ? (
          <View
            accessible
            accessibilityLabel={`${pendingTodayTitle(pendingToday)}. ${pendingTodayHint(pendingToday)}`}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2], marginBottom: space[3], padding: space[3], borderRadius: radius.lg, backgroundColor: colors.surface.band }}
          >
            <View style={{ paddingTop: space[0.5] }}>
              <MGIcon name="bell" size={16} color={colors.action.link} />
            </View>
            <MGText variant="bodySmall" style={{ flex: 1 }}>
              <MGText variant="bodySmall" style={{ fontFamily: fonts.bold }}>{pendingTodayTitle(pendingToday)}.</MGText>
              {' '}{pendingTodayHint(pendingToday)}
            </MGText>
          </View>
        ) : null}

        {actionError ? (
          <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={{ marginBottom: space[3] }}>
            {actionError}
          </MGText>
        ) : null}

        {requests.isError && requests.data ? (
          <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={{ marginBottom: space[3] }}>
            Não foi possível atualizar a lista. Os pedidos abaixo podem estar desatualizados.
          </MGText>
        ) : null}

        {status ?? list.map(item => (
          <RequestCard
            key={item.id}
            group={item.group}
            petName={item.pet_name}
            petWeightKg={item.pet_weight_kg}
            petPhotoUrl={item.pet_photo_url}
            petPhotoPath={item.pet_photo_id ? `/providers/requests/${item.id}/pet-photo?v=${item.pet_photo_id}` : null}
            customerName={item.customer_name}
            serviceName={item.service_name}
            scheduledAtLabel={requestDateLabel(item.scheduled_at)}
            location={item.customer_location}
            price={item.price}
            travelFee={bookingTravelFee(item)}
            totalPrice={item.total_price}
            tutorProducts={item.tutor_products}
            areaNotice={areaNotice(item.area_status, item.booking_status)}
            conflictLines={scheduleWarningLines(item.schedule_warnings)}
            blocked={respond.isPending}
            responding={respond.isPending && respond.variables?.bookingId === item.id ? respond.variables.response : null}
            onAccept={() => { void answer(item.id, 'accept') }}
            onReject={() => { void answer(item.id, 'reject') }}
            onOpen={() => navigation.navigate('ProviderRequestProfile', { bookingId: item.id })}
          />
        ))}
      </ScrollView>
    </MGScreen>
  )
}
