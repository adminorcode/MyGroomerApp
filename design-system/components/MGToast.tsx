import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { create } from 'zustand'
import MGIcon, { MGIconName } from './MGIcon'
import MGText from './MGText'
import { useMGTheme } from '../theme/useMGTheme'
import { useReduceMotion } from '../theme/useReduceMotion'
import { motionEasing } from '../tokens'

export type MGToastTone = 'error' | 'warning' | 'info' | 'success'

type Toast = { id: number, message: string, tone: MGToastTone }

/** Tempo na tela: o bastante para ler uma frase curta. */
export const MG_TOAST_DURATION = 4000

const useToastStore = create<{ toast: Toast | null, hide: (id: number) => void }>((set) => ({
  toast: null,
  hide: (id) => set((state) => (state.toast?.id === id ? { toast: null } : state)),
}))

let nextId = 0

/** Aviso curto que some sozinho (seção 7.1, `MGToast`). Um aviso novo substitui o anterior. */
export function showToast(message: string, tone: MGToastTone = 'error') {
  nextId += 1
  useToastStore.setState({ toast: { id: nextId, message, tone } })
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message)
}

const ICON: Record<MGToastTone, MGIconName> = {
  error: 'circle-alert',
  warning: 'circle-alert',
  info: 'info',
  success: 'check',
}

/** Montado uma vez na raiz do app. */
export function MGToastHost() {
  const toast = useToastStore((state) => state.toast)
  const hide = useToastStore((state) => state.hide)
  const { colors, space, radius, elevation, motion } = useMGTheme()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReduceMotion()
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (!toast) return
    progress.setValue(0)
    Animated.timing(progress, {
      toValue: 1,
      duration: reduceMotion ? 0 : motion.overlay,
      easing: motionEasing.enter,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
    const timer = setTimeout(() => hide(toast.id), MG_TOAST_DURATION)
    return () => clearTimeout(timer)
  }, [toast, hide, progress, reduceMotion, motion.overlay])

  if (!toast) return null

  const foreground = colors.feedback[toast.tone]
  const surfaceKey = `${toast.tone}Surface` as const
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.layer]}>
      <Animated.View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: space[4],
          right: space[4],
          // No topo: embaixo ficam o botão de enviar e a barra de abas.
          top: insets.top + space[2],
          alignItems: 'center',
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-motion.enterOffset, 0] }) }],
        }}
      >
        <Pressable
          testID="mg-toast"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityHint="Toque para fechar"
          onPress={() => hide(toast.id)}
          style={[
            styles.toast,
            elevation.overlay,
            {
              gap: space[2],
              paddingHorizontal: space[4],
              paddingVertical: space[3],
              borderRadius: radius.lg,
              backgroundColor: colors.feedback[surfaceKey],
              borderColor: foreground,
            },
          ]}
        >
          <MGIcon name={ICON[toast.tone]} size={18} color={foreground} />
          <MGText variant="body" style={{ flexShrink: 1, color: foreground }}>{toast.message}</MGText>
        </Pressable>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  layer: { zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 480,
    width: '100%',
    borderWidth: 1,
  },
})
