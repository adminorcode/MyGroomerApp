import { StyleSheet, View } from 'react-native'
import { APP_NAME } from '../../constants/brand'
import { layout } from '../../constants/theme'
import MGArtwork from '../../design-system/components/MGArtwork'
import MGText from '../../design-system/components/MGText'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import ProfileHeaderButton from './ProfileHeaderButton'

type Props = {
    onProfilePress: () => void
}

/**
 * Topo autenticado (plano 028): marca à esquerda e conta à direita.
 * Uma instância por tela, acima das faixas contextuais de cada fluxo.
 * v1.1: barra sobre `surface.canvas`; avatar branco com borda `border.subtle`.
 */
export default function AppHeader({ onProfilePress }: Props) {
    const { colors, space } = useMGTheme()

    return (
        <View style={[styles.bar, { backgroundColor: colors.surface.canvas, borderBottomColor: colors.border.subtle, paddingHorizontal: space[4], paddingVertical: space[2] }]}>
            <View style={[styles.row, { maxWidth: layout.contentMaxWidth, gap: space[2] }]}>
                <View style={[styles.brand, { gap: space[2] }]}>
                    {/* v1.1 (plano 056): símbolo em quadrado rosa de 32, raio 8, direto sobre o canvas. */}
                    <View style={[styles.mark, { borderRadius: space[2], backgroundColor: colors.action.primary }]}>
                        <MGArtwork name="brand-symbol" width={32} height={32} />
                    </View>
                    <MGText variant="subheading" numberOfLines={1} style={styles.name}>{APP_NAME}</MGText>
                </View>
                <ProfileHeaderButton size={40} onPress={onProfilePress} />
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    bar: { borderBottomWidth: StyleSheet.hairlineWidth },
    row: {
        width: '100%',
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    brand: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
    },
    mark: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    name: {
        flexShrink: 1,
    },
})
