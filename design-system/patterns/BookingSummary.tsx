import { space as tokSpace } from '../tokens'
import { StyleSheet, View } from 'react-native'
import MGCard from '../components/MGCard'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type BookingSummaryRow = {
  label: string
  value: string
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
}

export default function BookingSummary({
  title = 'Resumo',
  rows,
  totalLabel,
  totalValue,
  footnote,
  ticket = false,
  paymentTitle = 'Pagamento',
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
          {totalLabel && totalValue ? (
            <View style={[styles.row, styles.totalRow, { marginTop: space[3] }]} accessibilityLabel={`${totalLabel}: ${totalValue}`}>
              <MGText variant="bodySmall" color="secondary">{totalLabel}</MGText>
              <MGText variant="numeric" color="support">{totalValue}</MGText>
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
})
