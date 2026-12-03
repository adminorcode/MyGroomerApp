import { Modal, Platform, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native'
import { useEffect, useState } from 'react'
import { MGButton, MGIcon, MGIconButton, MGSheetScrim, MGText, MGTextField } from '../../design-system/components'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { blockInstants, blockRangeError } from './agendaPeriod'

// Data da folha: exibida e digitada como DD/MM/AAAA; a API recebe AAAA-MM-DD (conversão só na borda).
const isoToBrDate = (iso: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso
}

const maskBrDate = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

const brDateToIso = (text: string): string | null => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!match) return null
  const [, day, month, year] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const valid = date.getUTCFullYear() === Number(year)
    && date.getUTCMonth() === Number(month) - 1
    && date.getUTCDate() === Number(day)
  return valid ? `${year}-${month}-${day}` : null
}

// Hora: máscara HH:MM na digitação; a validação (intervalos de 15 min, fim depois do início) é a de `blockRangeError`.
export const maskTime = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

type Props = {
  visible: boolean
  initialDate: string
  submitting: boolean
  onClose: () => void
  onConfirm: (starts_at: string, ends_at: string) => void
}

export default function BlockTimeSheet({ visible, initialDate, submitting, onClose, onConfirm }: Props) {
  const { colors, space, radius } = useMGTheme()
  const insets = useSafeAreaInsets()
  const [date, setDate] = useState(isoToBrDate(initialDate))
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('10:00')

  useEffect(() => {
    if (!visible) return
    setDate(isoToBrDate(initialDate))
    setStart('09:00')
    setEnd('10:00')
  }, [visible, initialDate])

  const isoDate = brDateToIso(date)
  const error = blockRangeError(isoDate ?? date, start, end)
  const dateError = error && /data/.test(error) ? error : undefined
  const startError = error && /início/.test(error) && !/depois/.test(error) ? error : undefined
  const endError = error && !dateError && !startError ? error : undefined

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}
      >
        <MGSheetScrim visible={visible} />
        <Pressable accessibilityElementsHidden importantForAccessibility="no" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} />
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: '90%',
            width: '100%',
            maxWidth: 720,
            backgroundColor: colors.surface.default,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            overflow: 'hidden',
          }}
        >
          {/* v1.1 (057): folha branca com alça, título Nunito 800 e fechar só com ícone. */}
          <View style={{ alignItems: 'center', paddingTop: space[2] }}>
            <View style={{ width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.border.subtle }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingLeft: space[4], paddingRight: space[2], paddingTop: space[2] }}>
            <MGText variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>Bloquear horário</MGText>
            <MGIconButton
              accessibilityLabel="Fechar"
              icon={<MGIcon name="x" size={20} color={colors.text.primary} />}
              onPress={onClose}
            />
          </View>
          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[1], paddingBottom: space[2], gap: space[1] }}>
            <MGText variant="bodySmall" color="secondary" style={{ marginBottom: space[3] }}>Defina um intervalo indisponível na sua agenda.</MGText>
            <MGTextField
              label="Data"
              icon="calendar-days"
              value={date}
              onChangeText={text => setDate(maskBrDate(text))}
              autoCapitalize="none"
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={10}
              placeholder="DD/MM/AAAA"
              error={dateError}
              helperText={dateError ? undefined : 'DD/MM/AAAA'}
            />
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MGTextField
                  label="Início"
                  icon="clock-3"
                  value={start}
                  onChangeText={text => setStart(maskTime(text))}
                  autoCapitalize="none"
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="HH:MM"
                  error={startError}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MGTextField
                  label="Fim"
                  icon="clock-3"
                  value={end}
                  onChangeText={text => setEnd(maskTime(text))}
                  autoCapitalize="none"
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="HH:MM"
                  error={endError}
                />
              </View>
            </View>
            {startError || endError ? null : (
              <MGText variant="caption" color="secondary">Intervalos de 15 minutos.</MGText>
            )}
          </ScrollView>
          <View style={{ padding: space[4], paddingBottom: space[4] + insets.bottom }}>
            <MGButton
              label="Confirmar bloqueio"
              size="lg"
              loading={submitting}
              disabled={!!error || submitting}
              onPress={() => {
                if (!isoDate || error || submitting) return
                const range = blockInstants(isoDate, start, end)
                onConfirm(range.starts_at, range.ends_at)
              }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
