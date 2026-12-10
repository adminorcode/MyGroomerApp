import { useEffect, useRef } from 'react'
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native'
import MGIcon from './MGIcon'
import MGText from './MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type MGImageViewerPhoto = {
  /** URI local já carregada; `null` enquanto baixa. */
  uri: string | null
  /** Texto alternativo da foto (ex.: "Foto de trabalho 2"). */
  label: string
  /** Falha ao baixar: mostra o aviso no lugar da foto. */
  error?: string | null
}

type Props = {
  visible: boolean
  photos: MGImageViewerPhoto[]
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  /** Título do grupo (ex.: "Fotos de trabalhos"). */
  title: string
  testID?: string
}

const THUMB = 56

/**
 * 072 — galeria em tela cheia. Foto grande com "n de N", anterior/próxima por botão e pelas
 * setas do teclado, Esc fecha. No computador, as miniaturas ficam numa faixa embaixo.
 */
export default function MGImageViewer({ visible, photos, index, onIndexChange, onClose, title, testID = 'mg-image-viewer' }: Props) {
  const { colors, space, radius } = useMGTheme()
  const { width } = useWindowDimensions()
  const total = photos.length
  const current = photos[Math.min(index, total - 1)]
  const hasPrev = index > 0
  const hasNext = index < total - 1
  const closeRef = useRef<View>(null)
  const strip = total > 1 && width >= 600

  // Setas e Esc no navegador; o foco começa no botão de fechar.
  const handlers = useRef({ onIndexChange, onClose, index, total })
  handlers.current = { onIndexChange, onClose, index, total }
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return
    const onKey = (event: KeyboardEvent) => {
      const { index: at, total: count } = handlers.current
      // Captura no documento: Esc fecha só a galeria, não o painel de detalhe por trás (MGSplitView).
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); handlers.current.onClose() }
      else if (event.key === 'ArrowLeft' && at > 0) { event.preventDefault(); handlers.current.onIndexChange(at - 1) }
      else if (event.key === 'ArrowRight' && at < count - 1) { event.preventDefault(); handlers.current.onIndexChange(at + 1) }
    }
    document.addEventListener('keydown', onKey, true)
    const timer = setTimeout(() => (closeRef.current as unknown as HTMLElement | null)?.focus?.(), 50)
    return () => { document.removeEventListener('keydown', onKey, true); clearTimeout(timer) }
  }, [visible])

  if (!current) return null
  const onDark = colors.text.inverse

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        testID={testID}
        role="dialog"
        aria-modal
        aria-label={`${title}: foto ${index + 1} de ${total}`}
        accessibilityViewIsModal
        style={[styles.fill, { backgroundColor: colors.overlay.viewer }]}
      >
        <View style={[styles.bar, { paddingHorizontal: space[4], paddingVertical: space[3], gap: space[3] }]}>
          <View style={styles.barText}>
            <MGText variant="label" style={{ color: onDark }} numberOfLines={1}>{title}</MGText>
            <MGText testID={`${testID}-counter`} variant="bodySmall" style={{ color: onDark, opacity: 0.8 }} accessibilityLiveRegion="polite">
              {`${index + 1} de ${total}`}
            </MGText>
          </View>
          <RoundButton ref={closeRef} testID={`${testID}-close`} label="Fechar galeria" icon="x" onPress={onClose} />
        </View>

        <View style={[styles.stage, { paddingHorizontal: space[4], gap: space[3] }]}>
          <RoundButton testID={`${testID}-prev`} label="Foto anterior" icon="chevron-left" onPress={() => onIndexChange(index - 1)} disabled={!hasPrev} />
          <View style={styles.photoBox}>
            {current.uri ? (
              <Image
                testID={`${testID}-photo`}
                source={{ uri: current.uri }}
                accessibilityLabel={current.label}
                resizeMode="contain"
                style={styles.photo}
              />
            ) : current.error ? (
              <View style={[styles.center, { gap: space[2] }]}>
                <MGIcon name="image" size={32} color={onDark} />
                <MGText variant="bodySmall" style={{ color: onDark }}>{current.error}</MGText>
              </View>
            ) : (
              <ActivityIndicator size="large" color={onDark} accessibilityLabel="Carregando a foto" />
            )}
          </View>
          <RoundButton testID={`${testID}-next`} label="Próxima foto" icon="chevron-right" onPress={() => onIndexChange(index + 1)} disabled={!hasNext} />
        </View>

        {strip ? (
          <ScrollView
            horizontal
            role="list"
            aria-label="Miniaturas"
            contentContainerStyle={[styles.strip, { gap: space[2], padding: space[3] }]}
            style={styles.stripScroll}
          >
            {photos.map((photo, at) => (
              <Pressable
                key={at}
                role="listitem"
                testID={`${testID}-thumb-${at}`}
                accessibilityRole="button"
                accessibilityLabel={`Ver foto ${at + 1} de ${total}`}
                aria-current={at === index ? true : undefined}
                onPress={() => onIndexChange(at)}
                style={[
                  styles.thumb,
                  { borderRadius: radius.sm, borderColor: at === index ? onDark : 'transparent', opacity: at === index ? 1 : 0.6 },
                  { cursor: 'pointer' } as unknown as ViewStyle,
                ]}
              >
                {photo.uri ? <Image source={{ uri: photo.uri }} resizeMode="cover" style={[styles.thumbImage, { borderRadius: radius.sm - 2 }]} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  )
}

type RoundProps = { label: string; icon: 'x' | 'chevron-left' | 'chevron-right'; onPress: () => void; disabled?: boolean; testID?: string }

const RoundButton = ({ ref, label, icon, onPress, disabled, testID }: RoundProps & { ref?: React.Ref<View> }) => {
  const { colors } = useMGTheme()
  return (
    <Pressable
      ref={ref}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={state => [
        styles.round,
        {
          backgroundColor: (state as { hovered?: boolean }).hovered && !disabled ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.12)',
          opacity: disabled ? 0.3 : 1,
        },
        { cursor: disabled ? 'default' : 'pointer' } as unknown as ViewStyle,
      ]}
    >
      <MGIcon name={icon} size={24} color={colors.text.inverse} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center' },
  barText: { flex: 1, minWidth: 0 },
  stage: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  photoBox: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stripScroll: { flexGrow: 0 },
  strip: { flexGrow: 1, justifyContent: 'center' },
  thumb: { width: THUMB, height: THUMB, borderWidth: 2, overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
})
