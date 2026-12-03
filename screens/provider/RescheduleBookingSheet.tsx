import { useMemo, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { MGButton, MGChip, MGIcon, MGIconButton, MGSheetScrim, MGText } from '../../design-system/components'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useRescheduleBooking, useRescheduleBookingSlots } from '../../hooks/useBooking'
import { getErrorMessage } from '../../utils/error'

type Props = {
  visible: boolean
  bookingId: string
  providerServiceId: string
  petId?: string | null
  onClose: () => void
  onSuccess: () => void
}

const timezone = 'America/Sao_Paulo'

function calendarDates(count: number) {
  const items: string[] = []
  const now = new Date()
  for (let offset = 0; offset < count; offset += 1) {
    const probe = new Date(now.getTime() + offset * 86400000)
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(probe).map(part => [part.type, part.value]))
    items.push(`${parts.year}-${parts.month}-${parts.day}`)
  }
  return items
}

function dateChipLabel(value: string) {
  const date = new Date(`${value}T12:00:00-03:00`)
  return new Intl.DateTimeFormat('pt-BR', { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'short' }).format(date)
}

function slotLabel(value: string) {
  const date = new Date(value)
  return new Intl.DateTimeFormat('pt-BR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(date)
}

export default function RescheduleBookingSheet({
  visible,
  bookingId,
  providerServiceId,
  petId,
  onClose,
  onSuccess,
}: Props) {
  const { colors, space, radius } = useMGTheme()
  const insets = useSafeAreaInsets()
  const dates = useMemo(() => calendarDates(14), [])
  const [date, setDate] = useState(dates[0] ?? '')
  const [slot, setSlot] = useState<string | null>(null)
  const slots = useRescheduleBookingSlots(bookingId, providerServiceId, petId, date, visible)
  const reschedule = useRescheduleBooking()
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (!slot) return
    setError(null)
    try {
      await reschedule.mutateAsync({ bookingId, scheduled_at: slot })
      onSuccess()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <MGSheetScrim visible={visible} />
        <Pressable accessibilityElementsHidden importantForAccessibility="no" style={[StyleSheet.absoluteFill, { zIndex: 0 }]} onPress={onClose} />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { zIndex: 1, backgroundColor: colors.surface.default, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }]}
        >
          {/* v1.1 (057): folha branca com alça, título Nunito 800 e fechar só com ícone. */}
          <View style={{ alignItems: 'center', paddingTop: space[2] }}>
            <View style={{ width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.border.subtle }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], paddingLeft: space[4], paddingRight: space[2], paddingTop: space[2] }}>
            <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>Reagendar atendimento</MGText>
            <MGIconButton accessibilityLabel="Fechar" icon={<MGIcon name="x" size={20} color={colors.text.primary} />} onPress={onClose} disabled={reschedule.isPending} />
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[2], gap: space[3] }} keyboardShouldPersistTaps="handled">
            <MGText variant="bodySmall" color="secondary">Escolha uma nova data e um horário livre. O tutor precisa aceitar.</MGText>
            <View style={{ gap: space[1] }}>
              <MGText variant="caption" caps color="secondary" accessibilityRole="header">Nova data</MGText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Nova data" contentContainerStyle={{ gap: space[2] }}>
                {dates.map(item => (
                  <MGChip
                    key={item}
                    label={dateChipLabel(item)}
                    size="sm"
                    selected={item === date}
                    onPress={() => { setDate(item); setSlot(null) }}
                  />
                ))}
              </ScrollView>
            </View>
            <View style={{ gap: space[1] }}>
              <MGText variant="caption" caps color="secondary" accessibilityRole="header">Novo horário</MGText>
              {slots.isLoading ? (
                <View accessibilityRole="progressbar" accessibilityLabel="Carregando horários disponíveis" style={{ paddingVertical: space[4], flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  <ActivityIndicator color={colors.action.primary} />
                  <MGText variant="bodySmall" color="secondary">Carregando horários disponíveis</MGText>
                </View>
              ) : slots.isError ? (
                <View style={{ gap: space[2], alignItems: 'flex-start' }}>
                  <MGText variant="bodySmall" color="error" accessibilityRole="alert">Não foi possível carregar os horários.</MGText>
                  <MGButton label="Tentar novamente" variant="secondary" size="sm" fullWidth={false} onPress={() => { void slots.refetch() }} />
                </View>
              ) : (slots.data?.length ?? 0) === 0 ? (
                <MGText variant="bodySmall" color="secondary" style={{ paddingVertical: space[2] }}>Nenhum horário livre neste dia.</MGText>
              ) : (
                <View style={[styles.slotGrid, { columnGap: space[2] }]}>
                  {slots.data!.map(item => (
                    <View key={item} style={styles.slotCell}>
                      <MGChip
                        label={slotLabel(item)}
                        fill
                        selected={slot === item}
                        onPress={() => setSlot(item)}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
            {error ? (
              <MGText variant="bodySmall" color="error" accessibilityRole="alert">{error}</MGText>
            ) : null}
          </ScrollView>
          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] + insets.bottom, gap: space[1] }}>
            <MGButton label="Enviar novo horário" size="lg" onPress={() => { void submit() }} loading={reschedule.isPending} disabled={!slot || reschedule.isPending} />
            <MGButton label="Cancelar" variant="tertiary" onPress={onClose} disabled={reschedule.isPending} />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '90%', width: '100%', maxWidth: 720, overflow: 'hidden' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Quatro horários por linha em 390 px; em telas largas a célula mantém um mínimo legível.
  slotCell: { width: '23%' },
})
