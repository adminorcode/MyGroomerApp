import { StyleSheet, View } from 'react-native'
import { APP_NAME } from '../../constants/brand'
import { layout } from '../../constants/theme'
import MGArtwork from '../../design-system/components/MGArtwork'
import MGText from '../../design-system/components/MGText'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useWideNavigation } from '../../navigation/wideNavigation'

/**
 * Marca do app: símbolo em quadrado rosa de 32, raio 8, e o nome (plano 056).
 * Usada na barra de marca (telas estreitas) e no topo da coluna lateral (telas largas).
 */
export function BrandMark() {
    const { colors, space } = useMGTheme()
    return (
        <View testID="brand-mark" style={[styles.brand, { gap: space[2] }]}>
            <View style={[styles.mark, { borderRadius: space[2], backgroundColor: colors.action.primary }]}>
                <MGArtwork name="brand-symbol" width={32} height={32} />
            </View>
            <MGText variant="subheading" numberOfLines={1} style={styles.name}>{APP_NAME}</MGText>
        </View>
    )
}

/**
 * Barra de marca (D-NAV-03, parte 1): só a marca, sem avatar. Renderizada pelas telas raiz
 * das abas (via `MGScreen brandBar` ou direto), por isso acompanha a tela na transição da pilha.
 * A partir de 768 px a marca mora na coluna lateral e esta barra não aparece (resta um respiro).
 * O inset superior já foi consumido pelo contêiner autenticado (`navigation/index.tsx`).
 */
export default function BrandBar() {
    const { colors, space } = useMGTheme()
    const wide = useWideNavigation()
    // Em tela larga a marca está na coluna; fica só o respiro que a barra dava acima do título.
    if (wide) return <View testID="brand-bar-spacer" style={{ height: space[5] }} />

    return (
        <View
            testID="brand-bar"
            style={[styles.bar, { backgroundColor: colors.surface.canvas, borderBottomColor: colors.border.subtle, paddingHorizontal: space[4], paddingVertical: space[2] }]}
        >
            <View style={[styles.row, { maxWidth: layout.contentMaxWidth }]}>
                <BrandMark />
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
    },
    brand: {
        flexShrink: 1,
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
