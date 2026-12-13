import { ReactNode, useState } from 'react'
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native'
import MGIcon from './MGIcon'
import MGText from './MGText'
import { useMGTheme } from '../theme/useMGTheme'
import { isFocusVisible } from '../theme/focusVisible'

export type MGDataTableColumn<T> = {
  key: string
  header: string
  /** Peso da coluna na largura restante (padrão 1). */
  flex?: number
  /** Largura fixa em px; tem prioridade sobre `flex`. */
  width?: number
  align?: 'left' | 'right'
  render: (row: T) => ReactNode
  /** testID da célula de cada linha. */
  cellTestID?: string
}

type Props<T> = {
  /**
   * Colunas fixas, ou uma função da largura medida da tabela: assim a tela junta colunas
   * (ex.: nome e e-mail numa célula) quando a tabela fica estreita, sem rolagem horizontal.
   */
  columns: MGDataTableColumn<T>[] | ((tableWidth: number) => MGDataTableColumn<T>[])
  rows: T[]
  rowKey: (row: T) => string
  /** Nome da tabela para leitores de tela. */
  label: string
  onRowPress?: (row: T) => void
  /** Texto lido ao focar a linha clicável (ex.: "Banho, 04/12. Abrir detalhes"). */
  rowLabel?: (row: T) => string
  rowTestID?: (row: T) => string
  /** Lista em atualização: linhas esmaecidas, sem bloquear. */
  dimmed?: boolean
  testID?: string
}

/**
 * 071 — tabela de dados para telas de painel no computador (área de admin).
 * Cabeçalho fixo de colunas, linhas compactas (48 px), linha inteira clicável com hover e foco por teclado.
 * Abaixo de 1024 px a tela mostra cartões no lugar desta tabela.
 */
export default function MGDataTable<T>({ columns: columnsProp, rows, rowKey, label, onRowPress, rowLabel, rowTestID, dimmed, testID }: Props<T>) {
  const { colors, space, radius } = useMGTheme()
  const clickable = Boolean(onRowPress)
  const [tableWidth, setTableWidth] = useState(0)
  // Antes da primeira medida, assume a largura de computador comum.
  const columns = typeof columnsProp === 'function' ? columnsProp(tableWidth || 1100) : columnsProp

  const cellStyle = (column: MGDataTableColumn<T>): ViewStyle => ({
    ...(column.width ? { width: column.width, flexShrink: 0 } : { flex: column.flex ?? 1, minWidth: 0 }),
    alignItems: column.align === 'right' ? 'flex-end' : 'flex-start',
    paddingHorizontal: space[3],
  })

  return (
    <View
      role="table"
      aria-label={label}
      testID={testID}
      onLayout={event => setTableWidth(event.nativeEvent.layout.width)}
      style={[styles.table, { borderColor: colors.border.subtle, borderRadius: radius.lg, backgroundColor: colors.surface.default, opacity: dimmed ? 0.6 : 1 }]}
    >
      <View role="row" style={[styles.row, styles.header, { borderBottomColor: colors.border.subtle, backgroundColor: colors.surface.canvas, paddingHorizontal: space[2] }]}>
        {columns.map(column => (
          <View key={column.key} role="columnheader" style={cellStyle(column)}>
            <MGText variant="caption" caps color="secondary" numberOfLines={1}>{column.header}</MGText>
          </View>
        ))}
        {clickable ? <View style={styles.chevron} /> : null}
      </View>
      {rows.map((row, index) => (
        <TableRow
          key={rowKey(row)}
          last={index === rows.length - 1}
          onPress={onRowPress ? () => onRowPress(row) : undefined}
          label={rowLabel?.(row)}
          testID={rowTestID?.(row)}
        >
          {columns.map(column => (
            <View key={column.key} role="cell" style={cellStyle(column)} testID={column.cellTestID}>
              {column.render(row)}
            </View>
          ))}
        </TableRow>
      ))}
    </View>
  )
}

function TableRow({ children, last, onPress, label, testID }: { children: ReactNode; last: boolean; onPress?: () => void; label?: string; testID?: string }) {
  const { colors, space } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const base: ViewStyle = { ...styles.row, ...styles.body, paddingHorizontal: space[2], borderBottomColor: colors.border.subtle, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth }

  if (!onPress) {
    return <View role="row" testID={testID} aria-label={label} style={base}>{children}</View>
  }
  return (
    <Pressable
      role="row"
      testID={testID}
      aria-label={label}
      onPress={onPress}
      onFocus={event => setFocused(isFocusVisible(event))}
      onBlur={() => setFocused(false)}
      style={state => {
        const hovered = (state as { hovered?: boolean }).hovered
        return [
          base,
          { backgroundColor: state.pressed ? colors.surface.band : hovered ? colors.surface.canvas : 'transparent' },
          focused ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: -2 } as unknown as ViewStyle) : null,
          { cursor: 'pointer' } as unknown as ViewStyle,
        ]
      }}
    >
      {children}
      <View style={styles.chevron} aria-hidden>
        <MGIcon name="chevron-right" size={18} color={colors.text.secondary} />
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  table: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', width: '100%' },
  row: { flexDirection: 'row', alignItems: 'center' },
  header: { minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { minHeight: 52, paddingVertical: 8 },
  chevron: { width: 28, alignItems: 'flex-end' },
})
