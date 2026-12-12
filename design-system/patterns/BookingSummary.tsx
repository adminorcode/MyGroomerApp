import { space as tokSpace } from '../tokens'
import { StyleSheet, View } from 'react-native'
import MGCard from '../components/MGCard'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type BookingSummaryRow = {
  label: string
  value: string
}

/** Plano 059: linha do cartão de valor (Serviço, Deslocamento), com linha auxiliar opcional. */
export type BookingPaymentRow = BookingSummaryRow & {
  detail?: string | null
  testID?: string
}

type Props = {
  title?: string
  rows: BookingSummaryRow[]
  totalLabel?: string
  totalValue?: string
  footnote?: string
  /**
   * v1.1 (plano 056): o valor sai do cartão de detalhes e vai para um cartão
   * "Pagamento" próprio, com o preço em `numeric`. Resumo da solicitação e detalhe.
   */
  ticket?: boolean
  /** Título do cartão de valor quando `ticket`. */
  paymentTitle?: string
  /** Plano 059: linhas antes do total, no cartão de valor (só com `ticket`). Opcional. */
  paymentRows?: BookingPaymentRow[]
  /**
   * Plano 059: o total é um texto ("A combinar com o profissional"), não um valor.
   * Sai em texto de corpo, sem a fonte numérica.
   */
  totalIsText?: boolean
}

export default function BookingSummary({
  title = 'Resumo',
  rows,
  totalLabel,
  totalValue,
  footnote,
  ticket = false,
  paymentTitle = 'Pagamento',
  paymentRows,
  totalIsText = false,
}: Props) {
  const { colors, space, fonts } = useMGTheme()

  // Linhas separadas por divisor `border.subtle`: rótulo à esquerda, valor em 600 à direita.
  const rowsBlock = (
    <>
      <MGText variant="subheading" accessibilityRole="header">{title}</MGText>
      {rows.length > 0 ? (
        <View style={{ marginTop: space[3] }}>
          {rows.map((row) => (
            <View
              key={`${row.label}-${row.value}`}
              accessibilityLabel={`${row.label}: ${row.value}`}
              style={[styles.row, { paddingVertical: space[3], borderTopWidth: 1, borderTopColor: colors.border.subtle }]}
            >
              <MGText variant="bodySmall" color="secondary" style={styles.label}>
                {row.label}
              </MGText>
              <MGText variant="bodySmall" style={[styles.value, { fontFamily: fonts.semibold }]}>
                {row.value}
              </MGText>
            </View>
          ))}
        </View>
      ) : null}
    </>
  )

  const footnoteBlock = footnote ? (
    <MGText variant="bodySmall" color="secondary" style={{ marginTop: space[2] }}>
      {footnote}
    </MGText>
  ) : null

  if (!ticket) {
    return (
      <MGCard>
        {rowsBlock}
        {totalLabel && totalValue ? (
          <View style={[styles.row, styles.totalRow, { paddingTop: space[3], borderTopWidth: 1, borderTopColor: colors.border.subtle }]} accessibilityLabel={`${totalLabel}: ${totalValue}`}>
            <MGText variant="title">{totalLabel}</MGText>
            <MGText variant="title" color="support" style={{ fontFamily: fonts.display }}>{totalValue}</MGText>
          </View>
        ) : null}
        {footnoteBlock}
      </MGCard>
    )
  }

  return (
    <View style={{ gap: space[3] }}>
      <MGCard testID="booking-summary-details">{rowsBlock}</MGCard>
      {(totalLabel && totalValue) || footnote ? (
        <MGCard testID="booking-summary-payment">
          <MGText variant="subheading" accessibilityRole="header">{paymentTitle}</MGText>
          {paymentRows && paymentRows.length > 0 ? (
            <View style={{ marginTop: space[3] }}>
              {paymentRows.map((row, index) => (
                <View
                  key={row.label}
                  testID={row.testID}
                  accessible
                  accessibilityLabel={`${row.label}: ${row.value}${row.detail ? `, ${row.detail}` : ''}`}
                  style={[
                    styles.row,
                    { paddingVertical: space[2] },
                    index > 0 ? { borderTopWidth: 1, borderTopColor: colors.border.subtle } : null,
                  ]}
                >
                  <MGText variant="bodySmall" color="secondary" style={styles.label}>{row.label}</MGText>
                  <View style={styles.valueColumn}>
                    <MGText variant="bodySmall" style={[styles.valueText, { fontFamily: fonts.semibold }]}>{row.value}</MGText>
                    {row.detail ? (
                      <MGText variant="caption" color="secondary" style={styles.valueText}>{row.detail}</MGText>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {totalLabel && totalValue ? (
            <View
              testID="booking-summary-total"
              style={[
                styles.row,
                styles.totalRow,
                paymentRows && paymentRows.length > 0
                  ? { marginTop: space[1], paddingTop: space[3], borderTopWidth: 1, borderTopColor: colors.border.subtle }
                  : { marginTop: space[3] },
              ]}
              accessible
              accessibilityLabel={`${totalLabel}: ${totalValue}`}
            >
              <MGText variant="bodySmall" color="secondary" style={styles.label}>{totalLabel}</MGText>
              {totalIsText ? (
                <MGText variant="body" color="support" style={[styles.value, { fontFamily: fonts.semibold }]}>{totalValue}</MGText>
              ) : (
                <MGText variant="numeric" color="support">{totalValue}</MGText>
              )}
            </View>
          ) : null}
          {footnoteBlock}
        </MGCard>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: tokSpace[3],
  },
  totalRow: {
    alignItems: 'center',
  },
  label: {
    flexShrink: 1,
    maxWidth: '42%',
  },
  value: {
    flex: 1,
    textAlign: 'right',
  },
  valueColumn: {
    flex: 1,
    alignItems: 'flex-end',
  },
  valueText: {
    textAlign: 'right',
  },
})
