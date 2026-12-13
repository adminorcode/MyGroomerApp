import { space as tokSpace } from '../tokens'
import { ReactNode, Ref } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View, ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import MGErrorState from './MGErrorState'
import { useMGTheme } from '../theme/useMGTheme'
import { layout } from '../../constants/theme'
import { useAuthenticatedChrome } from '../../navigation/authenticatedChrome'
import { useDesktopLayout } from '../../navigation/wideNavigation'
import BrandBar from '../../components/shared/AppHeader'

type Props = {
  children?: ReactNode
  scrollable?: boolean
  safeArea?: boolean
  background?: 'canvas' | 'default'
  /**
   * `teal` reserva a faixa do hub (busca, título). O fundo é o canvas; o rosa não pinta a faixa.
   * Só nos hubs (Início, Busca, Agenda, Solicitações, Conversas). Formulários e transações ficam em `plain`.
   */
  header?: 'plain' | 'teal'
  headerSlot?: ReactNode
  footer?: ReactNode
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  contentStyle?: ViewStyle
  scrollRef?: Ref<ScrollView>
  /**
   * Barra de marca no topo. Só nas telas raiz das abas (Início, Agendamentos, Conversas, Conta,
   * Agenda, Solicitações, Serviços). Some sozinha a partir de 768 px, onde a marca fica na coluna lateral.
   */
  brandBar?: boolean
  /**
   * `content` (padrão): coluna de leitura de 720 px, para o app do tutor e do profissional e formulários.
   * `wide`: largura de painel (até 1440 px, margem maior no computador). Só nas listas da área de admin (071).
   */
  width?: 'content' | 'wide'
}

export default function MGScreen({
  children,
  scrollable = false,
  safeArea = true,
  background = 'canvas',
  header = 'plain',
  headerSlot,
  footer,
  loading = false,
  error,
  onRetry,
  contentStyle,
  scrollRef,
  brandBar = false,
  width = 'content',
}: Props) {
  const { colors, space } = useMGTheme()
  const desktop = useDesktopLayout()
  const maxWidth = width === 'wide' ? layout.adminMaxWidth : layout.contentMaxWidth
  const gutter = width === 'wide' && desktop ? space[6] : space[4]
  const chrome = useAuthenticatedChrome()
  const edges = chrome ? (['left', 'right'] as const) : (['top', 'left', 'right'] as const)
  const bg = background === 'default' ? colors.surface.default : colors.surface.canvas
  const isTealHeader = header === 'teal'

  const body = loading ? (
    <View style={styles.centered} accessibilityLabel="Carregando">
      <ActivityIndicator size="large" color={colors.action.primary} />
    </View>
  ) : error ? (
    <View style={styles.centered}>
      <MGErrorState message={error} onRetry={onRetry} />
    </View>
  ) : scrollable ? (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={[
        { paddingHorizontal: gutter, paddingBottom: footer ? space[6] + space[5] : space[6], flexGrow: 1, width: '100%', maxWidth, alignSelf: 'center' },
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, paddingHorizontal: gutter, width: '100%', maxWidth, alignSelf: 'center' }, contentStyle]}>{children}</View>
  )

  const tealBand = isTealHeader ? (
    <View
      style={[
        styles.tealBand,
        {
          backgroundColor: colors.surface.canvas,
          borderBottomColor: colors.border.subtle,
          paddingHorizontal: space[4],
          paddingBottom: space[5],
          paddingTop: space[4],
        },
      ]}
    >
      <View style={{ width: '100%', maxWidth, alignSelf: 'center' }}>{headerSlot}</View>
    </View>
  ) : null

  const content = (
    <View style={[styles.root, { backgroundColor: bg }]}>
      {brandBar ? <BrandBar /> : null}
      {tealBand}
      {body}
      {footer ? (
        // Revisão UI (027): a faixa do rodapé ocupa a largura toda; só o conteúdo segue a coluna máxima.
        <View style={[styles.footer, { borderTopColor: colors.border.subtle, backgroundColor: colors.surface.default }]}>
          <View style={{ padding: space[4], width: '100%', maxWidth, alignSelf: 'center' }}>{footer}</View>
        </View>
      ) : null}
    </View>
  )

  if (!safeArea) return content

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: bg }]} edges={edges}>
      {content}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 },
  tealBand: { borderBottomWidth: StyleSheet.hairlineWidth },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokSpace[4],
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
