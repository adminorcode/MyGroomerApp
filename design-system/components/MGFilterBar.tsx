import { ReactNode } from 'react'
import { StyleSheet, View, ViewStyle } from 'react-native'
import { useMGTheme } from '../theme/useMGTheme'
import { useDesktopLayout } from '../../navigation/wideNavigation'

type Props = {
  /** Nome do grupo para leitores de tela (ex.: "Filtros de atendimentos"). */
  label: string
  children: ReactNode
  /** Fica no fim da linha (ex.: "Limpar filtros"). */
  trailing?: ReactNode
  testID?: string
}

type ItemProps = {
  children: ReactNode
  /** Largura no computador: `grow` divide o espaço restante; número fixa a largura em px. */
  /** `grow` estica, `auto` usa o tamanho do conteúdo (grupo de chips), número fixa a largura. */
  width?: 'grow' | 'auto' | number
}

/**
 * 071 — barra de filtros de painel. No computador, busca, selects e período ficam numa linha acima
 * da tabela, alinhados pela base. Abaixo de 1024 px os itens empilham na largura toda.
 */
export default function MGFilterBar({ label, children, trailing, testID }: Props) {
  const { space } = useMGTheme()
  const desktop = useDesktopLayout()
  return (
    <View role="group" aria-label={label} testID={testID} style={[desktop ? styles.row : styles.column, { gap: space[3] }]}>
      {children}
      {trailing ? <View style={desktop ? styles.trailing : styles.start}>{trailing}</View> : null}
    </View>
  )
}

export function MGFilterBarItem({ children, width = 'grow' }: ItemProps) {
  const desktop = useDesktopLayout()
  const style: ViewStyle = !desktop ? {} : width === 'grow' ? { flexGrow: 1, flexBasis: 240, minWidth: 200 } : width === 'auto' ? { flexShrink: 0 } : { width, flexShrink: 0 }
  return <View style={style}>{children}</View>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  column: { flexDirection: 'column' },
  trailing: { marginLeft: 'auto', alignSelf: 'flex-end' },
  start: { alignItems: 'flex-start' },
})
