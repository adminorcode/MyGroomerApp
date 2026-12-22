import { StyleSheet, View } from 'react-native'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'
import { radius } from '../tokens/radius'

export type ScheduleConflictNoticeProps = {
  /** Frases já prontas, uma por motivo. Sem frases, nada é exibido. */
  lines: string[]
  /** Plano 038: o mesmo aviso serve para a área de atendimento. */
  title?: string
  testID?: string
}

/** Plano 036: aviso de possível conflito na agenda. Informa, não bloqueia a resposta do profissional. */
export default function ScheduleConflictNotice({ lines, title = 'Possível conflito na agenda', testID }: ScheduleConflictNoticeProps) {
  const { colors, space } = useMGTheme()
  if (!lines.length) return null
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${title}. ${lines.join(' ')}`}
      style={[styles.box, { gap: space[2], padding: space[3], backgroundColor: colors.feedback.warningSurface }]}
    >
      <MGIcon name="circle-alert" size={18} color={colors.feedback.warning} />
      <View style={[styles.texts, { gap: space[0.5] }]}>
        <MGText variant="label" color="warning">{title}</MGText>
        {lines.map(line => (
          <MGText key={line} variant="bodySmall">{line}</MGText>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: radius.md },
  texts: { flex: 1, minWidth: 0 },
})
