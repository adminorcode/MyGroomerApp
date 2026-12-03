import { View, Text, Pressable, StyleSheet} from 'react-native'
import { radius, fonts, space, typography } from '../../constants/theme'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

type Props = {
    tabs: string[]
    activeTab: string
    onTabChange: (tab: string) => void
}

export default function SegmentedTabs({ tabs, activeTab, onTabChange }: Props) {
    const { colors } = useMGTheme()
  return (
    <View style={styles.container}>
      {tabs.map((tab) => (
        <Pressable key={tab} onPress={() => onTabChange(tab)} style={styles.tab}>
        <Text style={[styles.tabText, { color: activeTab === tab ? colors.action.link : colors.text.secondary }]}>
            {tab}
        </Text>
        {activeTab === tab && (
            <View style={[styles.indicator, { backgroundColor: colors.action.primary }]} />
        )}
    </Pressable>
      ))}   
    </View>
  )
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        gap: space[5],
    },
    tab: {
        paddingVertical: space[2]
    },
    tabText: {
        fontSize: typography.sizes.md,
        fontFamily: fonts.medium,
        textTransform: 'capitalize'
    },
    indicator: {
        height: 3,
        borderRadius: radius.pill,
        marginTop: space[1],
        width: '100%',
    }
})