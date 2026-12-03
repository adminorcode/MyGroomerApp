import { StyleSheet, View } from 'react-native'
import MGButton from '../components/MGButton'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  title?: string
  subtitle?: string
  onSelectTutor: () => void
  onSelectGroomer: () => void
  tutorLabel?: string
  groomerLabel?: string
  disabled?: boolean
}

/**
 * Plano 055 (quadro A-Welcome): escolha de perfil na folha branca das boas-vindas.
 * Título Nunito 800, apoio secundário e dois botões lg (48): tutor em `action.primary`,
 * profissional em contorno `action.link`.
 */
export default function ProfileRoleSelector({
  title = 'O cuidado que seu pet merece, pertinho de você',
  subtitle = 'Como você deseja começar?',
  onSelectTutor,
  onSelectGroomer,
  tutorLabel = 'Sou tutor',
  groomerLabel = 'Sou profissional',
  disabled = false,
}: Props) {
  const { colors, space } = useMGTheme()

  return (
    <View style={[styles.wrap, { gap: space[3] }]}>
      <MGText variant="heading" accessibilityRole="header" style={[styles.center, { paddingBottom: space[1] }]}>
        {title}
      </MGText>
      <MGText variant="bodySmall" color="secondary" style={styles.center}>
        {subtitle}
      </MGText>
      <MGButton
        label={tutorLabel}
        size="lg"
        disabled={disabled}
        iconLeft={<MGIcon name="heart" size={20} color={colors.text.inverse} />}
        onPress={onSelectTutor}
      />
      <MGButton
        label={groomerLabel}
        size="lg"
        variant="secondary"
        disabled={disabled}
        iconLeft={<MGIcon name="scissors" size={20} color={colors.action.link} />}
        onPress={onSelectGroomer}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  center: {
    textAlign: 'center',
  },
})
