import { StyleSheet, View } from 'react-native'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'
import { space as tokSpace } from '../tokens'
import { formatMoney } from '../../utils/formatMoney'
import { TravelFeeQuote, totalLabel, travelFeeRowValue } from '../../utils/travelFee'

export type PriceBreakdownProps = {
  /** Valor do serviço gravado no pedido. */
  servicePrice: number
  /** Taxa gravada; null em pedidos anteriores ao plano 059 (só o valor do serviço aparece). */
  fee: TravelFeeQuote | null
  /** Serviço + deslocamento gravados; null quando o por km ficou a combinar. */
  total: number | null | undefined
  testID?: string
  /** Tamanho do total: `numeric` (detalhe) ou `subheading` (confirmação compacta). */
  totalSize?: 'numeric' | 'subheading'
}

/**
 * Plano 059: Serviço, Deslocamento e Total estimado de um pedido já gravado.
 * O app não calcula nada: mostra os valores que a API gravou.
 */
export default function PriceBreakdown({ servicePrice, fee, total, testID, totalSize = 'numeric' }: PriceBreakdownProps) {
  const { colors, space, fonts } = useMGTheme()
  const feeRow = travelFeeRowValue(fee)
  const totalText = fee ? totalLabel(total) : formatMoney(servicePrice)
  const totalIsText = fee != null && total == null
  const totalTitle = fee ? 'Total estimado' : 'Valor estimado'

  return (
    <View testID={testID}>
      {feeRow ? (
        <>
          <Line label="Serviço" value={formatMoney(servicePrice)} testID={testID ? `${testID}-service` : undefined} />
          <Line
            label="Deslocamento"
            value={feeRow.value}
            detail={feeRow.detail}
            testID={testID ? `${testID}-travel` : undefined}
            divider
          />
        </>
      ) : null}
      <View
        accessible
        testID={testID ? `${testID}-total` : undefined}
        accessibilityLabel={`${totalTitle}: ${totalText}`}
        style={[
          styles.row,
          { alignItems: 'center', paddingTop: space[3] },
          feeRow ? { borderTopWidth: 1, borderTopColor: colors.border.subtle, marginTop: space[1] } : null,
        ]}
      >
        <MGText variant="bodySmall" color="secondary" style={styles.label}>{totalTitle}</MGText>
        {totalIsText ? (
          <MGText variant="body" color="support" style={[styles.valueText, { flex: 1, fontFamily: fonts.semibold }]}>{totalText}</MGText>
        ) : totalSize === 'numeric' ? (
          <MGText variant="numeric" color="support">{totalText}</MGText>
        ) : (
          <MGText variant="subheading" color="support" style={{ fontFamily: fonts.display }}>{totalText}</MGText>
        )}
      </View>
    </View>
  )
}

function Line({ label, value, detail, testID, divider = false }: {
  label: string
  value: string
  detail?: string | null
  testID?: string
  divider?: boolean
}) {
  const { colors, space, fonts } = useMGTheme()
  return (
    <View
      accessible
      testID={testID}
      accessibilityLabel={`${label}: ${value}${detail ? `, ${detail}` : ''}`}
      style={[
        styles.row,
        { paddingVertical: space[2] },
        divider ? { borderTopWidth: 1, borderTopColor: colors.border.subtle } : null,
      ]}
    >
      <MGText variant="bodySmall" color="secondary" style={styles.label}>{label}</MGText>
      <View style={styles.valueColumn}>
        <MGText variant="bodySmall" style={[styles.valueText, { fontFamily: fonts.semibold }]}>{value}</MGText>
        {detail ? <MGText variant="caption" color="secondary" style={styles.valueText}>{detail}</MGText> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: tokSpace[3] },
  label: { flexShrink: 1, maxWidth: '45%' },
  valueColumn: { flex: 1, alignItems: 'flex-end' },
  valueText: { textAlign: 'right' },
})
