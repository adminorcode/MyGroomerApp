import { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import MGButton from './MGButton'
import MGEnter from './MGEnter'
import MGText from './MGText'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  title: string
  description?: string
  illustration?: ReactNode
  actionLabel?: string
  onAction?: () => void
}

export default function MGEmptyState({
  title,
  description,
  illustration,
  actionLabel,
  onAction,
}: Props) {
  const { space } = useMGTheme()

  return (
    <MGEnter>
    <View style={[styles.wrap, { gap: space[3], padding: space[4] }]}>
      {illustration}
      <MGText variant="subheading" style={styles.center}>
        {title}
      </MGText>
      {description ? (
        <MGText variant="body" color="secondary" style={styles.center}>
          {description}
        </MGText>
      ) : null}
      {actionLabel && onAction ? (
        <MGButton label={actionLabel} onPress={onAction} fullWidth={false} style={{ alignSelf: 'center', paddingHorizontal: space[6] }} />
      ) : null}
    </View>
    </MGEnter>
  )
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
})
