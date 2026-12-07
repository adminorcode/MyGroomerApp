import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import { MGBadge, MGBadgeTone, MGEmptyState, MGErrorState, MGIcon, MGScreen, MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useGetProviderEarnings } from '../../hooks/useProviders'
import { ProviderTransaction, TransactionStatus } from '../../types/transaction.types'
import { formatMoney } from '../../utils/formatMoney'
import { useNavigation } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import type { ProfileStackParamList } from '../../navigation/types'
import ScreenHeader from '../../components/shared/ScreenHeader'

// Status do repasse com texto e ícone (R6), nos termos do canvas v1.1.
const STATUS: Record<TransactionStatus, { label: string, tone: MGBadgeTone, icon: 'check' | 'clock-3' | 'ban' }> = {
  [TransactionStatus.COMPLETED]: { label: 'Pago', tone: 'success', icon: 'check' },
  [TransactionStatus.PENDING]: { label: 'A receber', tone: 'warning', icon: 'clock-3' },
  [TransactionStatus.CANCELLED]: { label: 'Cancelado', tone: 'error', icon: 'ban' },
}

function formatDate(value: string) {
  const date = new Date(value)
  if (isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short', year: 'numeric' })
    .format(date)
    .replace(/\./g, '')
}

/**
 * Plano 057 (D-04): total recebido, valor a receber e o histórico de repasses que a API entrega.
 * O recorte por mês e a contagem de atendimentos do canvas ficam fora.
 * D-NAV-02: tela da pilha da Conta (rota `Earnings`), com voltar para a Conta. Sem barra de marca.
 */
export default function Earnings() {
  const { colors, space, radius, fonts } = useMGTheme()
  const { data, isLoading, isError, refetch } = useGetProviderEarnings()
  const navigation = useNavigation<StackNavigationProp<ProfileStackParamList, 'Earnings'>>()
  // Aberta por link direto, a pilha pode não ter a Conta embaixo: volta para ela mesmo assim.
  const back = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Profile'))
  const transactions = data?.transactions ?? []

  const statusIconColor = (tone: MGBadgeTone) =>
    tone === 'success' ? colors.feedback.success : tone === 'warning' ? colors.feedback.warning : colors.feedback.error

  const renderTransaction = (item: ProviderTransaction, index: number) => {
    const status = STATUS[item.transaction_status] ?? { label: String(item.transaction_status), tone: 'neutral' as MGBadgeTone, icon: 'clock-3' as const }
    return (
      <View
        key={item.id}
        accessible
        accessibilityLabel={`${item.service_name ?? 'Repasse'}, ${item.customer_name ?? 'Tutor'}, ${formatDate(item.created_at)}, ${formatMoney(item.amount)}, ${status.label}`}
        style={[
          styles.row,
          { gap: space[3], paddingVertical: space[4] },
          index > 0 ? { borderTopWidth: 1, borderTopColor: colors.border.subtle } : null,
        ]}
      >
        <View style={[styles.rowIcon, { backgroundColor: colors.surface.supportSubtle, borderRadius: radius.md }]}>
          <MGIcon name="trending-up" size={20} color={colors.support.strong} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: space[0.5] }}>
          <MGText variant="body" style={{ fontFamily: fonts.bold }}>{item.service_name ?? 'Repasse'}</MGText>
          {/* Data inteira visível: quebra linha em vez de reticências. */}
          <MGText variant="caption" color="secondary">{item.customer_name ?? 'Tutor'} · {formatDate(item.created_at)}</MGText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: space[1] }}>
          <MGText style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.support.default, fontVariant: ['tabular-nums'] }}>
            {formatMoney(item.amount)}
          </MGText>
          <MGBadge label={status.label} tone={status.tone} icon={<MGIcon name={status.icon} size={12} strokeWidth={2.5} color={statusIconColor(status.tone)} />} />
        </View>
      </View>
    )
  }

  return (
    <MGScreen>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: space[6], gap: space[4] }} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="Rendimentos"
          description="Acompanhe repasses e saldo pendente."
          showBackButton
          onBack={back}
        />

        {isLoading ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Carregando rendimentos" style={[styles.centered, { gap: space[2] }]}>
            <ActivityIndicator size="large" color={colors.support.default} />
            <MGText variant="bodySmall" color="secondary">Carregando rendimentos</MGText>
          </View>
        ) : isError ? (
          <View style={styles.centered}>
            <MGErrorState message="Não foi possível carregar os rendimentos." onRetry={() => { void refetch() }} />
          </View>
        ) : (
          <>
            {/* Destaque em support.default com texto branco (contraste 5,4:1). */}
            <View
              testID="earnings-summary"
              style={{ backgroundColor: colors.support.default, borderRadius: radius.lg, padding: space[4], gap: space[2] }}
            >
              <View accessible accessibilityLabel={`Total recebido ${formatMoney(data?.totalEarned ?? 0)}`}>
                <MGText variant="bodySmall" color="inverse">Total recebido</MGText>
                <MGText variant="numeric" large color="inverse">{formatMoney(data?.totalEarned ?? 0)}</MGText>
              </View>
              <View style={{ height: 1, backgroundColor: colors.surface.supportSubtle, opacity: 0.4 }} />
              <View accessible accessibilityLabel={`A receber ${formatMoney(data?.pending ?? 0)}`}>
                <MGText variant="caption" color="inverse">A receber</MGText>
                <MGText color="inverse" style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 28, fontVariant: ['tabular-nums'] }}>{formatMoney(data?.pending ?? 0)}</MGText>
              </View>
            </View>

            <View style={{ backgroundColor: colors.surface.default, borderColor: colors.border.subtle, borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: space[4], paddingTop: space[4] }}>
              <MGText variant="subheading" accessibilityRole="header" style={{ paddingBottom: space[1] }}>Histórico de repasses</MGText>
              {transactions.length === 0 ? (
                <View style={{ paddingBottom: space[4] }}>
                  <MGEmptyState title="Nenhum repasse" description="Nenhum repasse ainda. Atendimentos concluídos aparecem aqui." />
                </View>
              ) : (
                <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle }}>
                  {transactions.map(renderTransaction)}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </MGScreen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
})
