import { ReactNode, Ref } from 'react'
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view'
import { BandSheet } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

/** Coluna das telas de tarefa no desktop: a faixa e a folha ficam juntas no centro. */
export const AUTH_TASK_COLUMN = 560

type Props = {
  title: string
  subtitle?: string
  onBack?: () => void
  illustration?: ReactNode
  children: ReactNode
  /** Rodapé fixo fora da rolagem (CTA principal e link), sempre visível acima do teclado. */
  footer?: ReactNode
  scrollRef?: Ref<KeyboardAwareScrollView>
  testID?: string
}

/**
 * Plano 055 (AC-01, D-06): tela de tarefa de acesso. `BandSheet` (faixa `surface.band` e folha
 * branca) com a folha rolável pelo teclado. No desktop a tela vira uma coluna centralizada.
 */
export default function AuthTaskLayout({ title, subtitle, onBack, illustration, children, footer, scrollRef, testID }: Props) {
  const { colors, space } = useMGTheme()
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.surface.canvas }]} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.fill, styles.column]}>
          <BandSheet testID={testID} title={title} subtitle={subtitle} onBack={onBack} illustration={illustration} footer={footer}>
            <KeyboardAwareScrollView
              ref={scrollRef}
              style={[styles.fill, { marginHorizontal: -space[4], marginTop: -space[5], marginBottom: -space[4] }]}
              contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[5], paddingBottom: space[4], gap: space[4] }}
              keyboardShouldPersistTaps="handled"
              extraScrollHeight={space[6]}
              enableOnAndroid
            >
              {children}
            </KeyboardAwareScrollView>
          </BandSheet>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    minHeight: 0,
  },
  column: {
    width: '100%',
    maxWidth: AUTH_TASK_COLUMN,
    alignSelf: 'center',
  },
})
