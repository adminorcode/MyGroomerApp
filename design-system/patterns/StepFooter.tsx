import { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import MGButton from '../components/MGButton'
import MGIcon from '../components/MGIcon'
import MGIconButton from '../components/MGIconButton'
import MGText from '../components/MGText'
import { control } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  primaryLabel: string
  onPrimary: () => void
  primaryDisabled?: boolean
  loading?: boolean
  /** Sem `onBack`, o botão largo ocupa a linha inteira. */
  onBack?: () => void
  backLabel?: string
  /** Link opcional abaixo, por exemplo "Salvar e terminar depois". */
  linkLabel?: string
  onLink?: () => void
  primaryIcon?: ReactNode
  testID?: string
}

/** Plano 053, escopo 7: voltar só com ícone + botão largo, no rodapé de fluxos de passos. */
export default function StepFooter({
  primaryLabel,
  onPrimary,
  primaryDisabled = false,
  loading = false,
  onBack,
  backLabel = 'Voltar',
  linkLabel,
  onLink,
  primaryIcon,
  testID,
}: Props) {
  const { colors, space } = useMGTheme()

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors.surface.default,
        paddingTop: space[2],
        paddingHorizontal: space[4],
        paddingBottom: space[5],
        gap: space[1],
      }}
    >
      <View style={[styles.row, { gap: space[3] }]}>
        {onBack ? (
          <MGIconButton
            testID={testID ? `${testID}-back` : undefined}
            accessibilityLabel={backLabel}
            size="lg"
            variant="outline"
            icon={<MGIcon name="chevron-left" size={22} color={colors.text.primary} />}
            onPress={onBack}
          />
        ) : null}
        <View style={styles.primary}>
          <MGButton
            testID={testID ? `${testID}-primary` : undefined}
            label={primaryLabel}
            size="lg"
            disabled={primaryDisabled}
            loading={loading}
            iconRight={primaryIcon}
            onPress={onPrimary}
          />
        </View>
      </View>
      {linkLabel && onLink ? (
        <Pressable accessibilityRole="link" onPress={onLink} style={[styles.link, { padding: space[2] }]}>
          <MGText variant="label" color="link">{linkLabel}</MGText>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  primary: {
    flex: 1,
  },
  link: {
    alignSelf: 'center',
    minHeight: control.touch,
    justifyContent: 'center',
  },
})
