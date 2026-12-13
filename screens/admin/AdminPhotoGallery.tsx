import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, View, ViewStyle } from 'react-native'
import { MGIcon, MGImageViewer, MGText } from '../../design-system/components'
import type { MGImageViewerPhoto } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { isFocusVisible } from '../../design-system/theme/focusVisible'
import { useProtectedFile } from './verifications/useProtectedFile'

type Props = {
    /** Caminhos protegidos da API, na ordem de exibição. */
    paths: string[]
    /** Nome do grupo (lista e título da galeria). */
    title: string
    /** Texto alternativo de cada foto (índice a partir de 0). */
    photoLabel: (index: number) => string
    /** testID de cada miniatura: `${thumbTestID}-${índice}`. */
    thumbTestID: string
    /** Lado da miniatura em px. */
    size?: number
    viewerTestID?: string
}

/**
 * 072 — miniaturas que abrem a galeria em tela cheia (MGImageViewer).
 * Cada miniatura baixa a própria foto com o token; a galeria reaproveita o que já foi baixado.
 */
export default function AdminPhotoGallery({ paths, title, photoLabel, thumbTestID, size = 120, viewerTestID }: Props) {
    const { space } = useMGTheme()
    const [loaded, setLoaded] = useState<MGImageViewerPhoto[]>(() => paths.map((_, index) => ({ uri: null, label: photoLabel(index) })))
    const [open, setOpen] = useState<number | null>(null)

    const report = useCallback((index: number, uri: string | null, error: string | null) => {
        setLoaded(current => {
            const next = current.slice()
            next[index] = { ...next[index], uri, error }
            return next
        })
    }, [])

    return (
        <View style={{ gap: space[2] }}>
            <View role="list" aria-label={title} style={[styles.wrap, { gap: space[2] }]}>
                {paths.map((path, index) => (
                    <Thumb
                        key={path}
                        path={path}
                        index={index}
                        total={paths.length}
                        label={photoLabel(index)}
                        size={size}
                        testID={`${thumbTestID}-${index}`}
                        onLoaded={report}
                        onOpen={() => setOpen(index)}
                    />
                ))}
            </View>
            <MGText variant="caption" color="secondary">Clique numa foto para ampliar.</MGText>
            <MGImageViewer
                visible={open !== null}
                photos={loaded}
                index={open ?? 0}
                onIndexChange={setOpen}
                onClose={() => setOpen(null)}
                title={title}
                testID={viewerTestID}
            />
        </View>
    )
}

type ThumbProps = {
    path: string
    index: number
    total: number
    label: string
    size: number
    testID: string
    onLoaded: (index: number, uri: string | null, error: string | null) => void
    onOpen: () => void
}

function Thumb({ path, index, total, label, size, testID, onLoaded, onOpen }: ThumbProps) {
    const { colors, radius } = useMGTheme()
    const file = useProtectedFile(path)
    const [focused, setFocused] = useState(false)
    const [hovered, setHovered] = useState(false)

    // A galeria em tela cheia usa a mesma URI local da miniatura.
    useEffect(() => { onLoaded(index, file.uri, file.error) }, [index, file.uri, file.error, onLoaded])

    return (
        <Pressable
            role="listitem"
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={`${label}. Abrir foto ${index + 1} de ${total}`}
            onPress={onOpen}
            onHoverIn={() => setHovered(true)}
            onHoverOut={() => setHovered(false)}
            onFocus={event => setFocused(isFocusVisible(event))}
            onBlur={() => setFocused(false)}
            style={[
                styles.thumb,
                {
                    width: size,
                    height: size,
                    borderRadius: radius.md,
                    backgroundColor: colors.surface.canvas,
                    borderColor: hovered ? colors.text.primary : colors.border.subtle,
                },
                focused ? ({ outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.focus.ring, outlineOffset: 2 } as unknown as ViewStyle) : null,
                { cursor: 'zoom-in' } as unknown as ViewStyle,
            ]}
        >
            {file.uri ? (
                <Image accessibilityLabel={label} source={{ uri: file.uri }} resizeMode="cover" style={[styles.image, { borderRadius: radius.md - 1 }]} />
            ) : file.error ? (
                <MGIcon name="image" size={24} color={colors.text.secondary} />
            ) : (
                <ActivityIndicator accessibilityLabel={`Carregando foto ${index + 1}`} color={colors.action.primary} />
            )}
        </Pressable>
    )
}

const styles = StyleSheet.create({
    wrap: { flexDirection: 'row', flexWrap: 'wrap' },
    thumb: { borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    image: { width: '100%', height: '100%' },
})
