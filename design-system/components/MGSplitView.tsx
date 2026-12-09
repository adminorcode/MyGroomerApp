import { ReactNode, useEffect } from 'react'
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  /** Lista (fila) à esquerda, com rolagem própria. */
  list: ReactNode
  /** Detalhe do item escolhido, à direita, com rolagem própria. `null` mostra `placeholder`. */
  detail: ReactNode | null
  /** O que aparece à direita antes de escolher um item. */
  placeholder: ReactNode
  /** Nome da região de detalhe para leitores de tela. */
  detailLabel: string
  /** Esc fecha o detalhe (web). */
  onCloseDetail?: () => void
  /** Troca o conteúdo da rolagem do detalhe (volta ao topo ao abrir outro item). */
  detailKey?: string
  testID?: string
}

/**
 * 071 — lista e detalhe lado a lado para filas de trabalho no computador (Cadastros, Denúncias,
 * Avaliações). A lista fica fixa à esquerda e o item abre à direita, sem sair da fila.
 * Só para telas a partir de 1024 px: abaixo disso a tela usa a navegação para a tela de detalhe.
 */
export default function MGSplitView({ list, detail, placeholder, detailLabel, onCloseDetail, detailKey, testID }: Props) {
  const { colors, space, radius } = useMGTheme()
  const { width } = useWindowDimensions()
  const listWidth = width >= 1280 ? 400 : 340

  useEffect(() => {
    if (Platform.OS !== 'web' || !detail || !onCloseDetail) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseDetail() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detail, onCloseDetail])

  return (
    <View testID={testID} style={[styles.root, { gap: space[5] }]}>
      <View style={[styles.list, { width: listWidth }]}>
        <ScrollView style={styles.fill} contentContainerStyle={{ paddingBottom: space[6] }}>
          {list}
        </ScrollView>
      </View>
      <View
        role="region"
        aria-label={detailLabel}
        style={[styles.detail, { borderColor: colors.border.subtle, borderRadius: radius.lg, backgroundColor: detail ? colors.surface.canvas : colors.surface.default }]}
      >
        {detail ? (
          <ScrollView key={detailKey} style={styles.fill} contentContainerStyle={{ padding: space[5], paddingBottom: space[8], gap: space[5] }}>
            {detail}
          </ScrollView>
        ) : (
          <View style={[styles.placeholder, { padding: space[6] }]}>{placeholder}</View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch' },
  list: { flexShrink: 0, minHeight: 0 },
  detail: { flex: 1, minWidth: 0, minHeight: 0, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fill: { flex: 1, minHeight: 0 },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
