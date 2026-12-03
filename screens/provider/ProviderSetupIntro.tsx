import { View } from 'react-native'
import { MGText } from '../../design-system/components'
import MGArtwork from '../../design-system/components/MGArtwork'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

/** G03–G05 share the same compact introduction and supplied AS-04 artwork. */
export default function ProviderSetupIntro({ title, description }: { title: string; description: string }) {
  const { space } = useMGTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
        <MGText variant="heading" accessibilityRole="header">{title}</MGText>
        <MGText variant="bodySmall" color="secondary">{description}</MGText>
      </View>
      <MGArtwork name="professional" width={80} height={88} />
    </View>
  )
}
