import { ComponentProps } from 'react'
import { View } from 'react-native'
import { BandSheet } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { layout } from '../../constants/theme'

/**
 * Plano 056: `BandSheet` na coluna de conteúdo. No desktop a faixa e a folha
 * ficam centradas na largura máxima das telas, sobre o `surface.canvas`.
 */
export default function TaskSheet(props: ComponentProps<typeof BandSheet>) {
    const { colors } = useMGTheme()
    return (
        <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface.canvas }}>
            <BandSheet {...props} style={{ width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', ...(props.style ?? {}) }} />
        </View>
    )
}
