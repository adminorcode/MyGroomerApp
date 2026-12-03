import { StyleSheet, View } from 'react-native'
import MGButton from './MGButton'
import MGEnter from './MGEnter'
import MGText from './MGText'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  message: string
  onRetry?: () => void
  retryLabel?: string
}

export default function MGErrorState({
  message,
  onRetry,
  retryLabel = 'Tentar novamente',
}: Props) {
  const { space } = useMGTheme()

  return (
    <MGEnter>
    <View style={[styles.wrap, { gap: space[3], padding: space[4] }]}>
      <MGText variant="subheading" color="error" style={styles.center}>
        Algo deu errado
      </MGText>
      <MGText variant="body" color="secondary" style={styles.center}>
        {message}
      </MGText>
      {onRetry ? (
        <MGButton
          label={retryLabel}
          variant="secondary"
          onPress={onRetry}
          fullWidth={false}
          style={{ alignSelf: 'center', paddingHorizontal: space[6] }}
        />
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
