import { View } from 'react-native'
import { APP_NAME } from '../../constants/brand'
import { useMGTheme } from '../theme/useMGTheme'
import MGArtwork from './MGArtwork'
import MGText from './MGText'

export default function MGBrand({ compact = false }: { compact?: boolean }) {
  const { colors, space, radius } = useMGTheme()
  const size = compact ? 48 : 64
  return (
    <View style={{ alignItems: 'center', gap: space[2], paddingVertical: space[4] }}>
      <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: colors.action.primary, alignItems: 'center', justifyContent: 'center' }}>
        <MGArtwork name="brand-symbol" width={size} />
      </View>
      <MGText variant={compact ? 'subheading' : 'display'} style={{ textAlign: 'center' }}>{APP_NAME}</MGText>
    </View>
  )
}
