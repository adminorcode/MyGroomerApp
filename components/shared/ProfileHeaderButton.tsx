import { Image, Pressable, StyleSheet, Text, StyleProp, View, ViewStyle } from 'react-native'
import { useAuthStore } from '../../store/authStore'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts } from '../../constants/theme'
import { control, palette } from '../../design-system/tokens'

type Props = {
    avatarUri?: string | null
    size?: number
    style?: StyleProp<ViewStyle>
    onPress: () => void
    /** Disco branco quando o botão fica sobre uma faixa colorida. */
    onColor?: boolean
}

/**
 * v1.1 (plano 056): avatar branco com borda `border.subtle` e inicial em `action.link`
 * (Nunito 800), nos dois papéis. Padding transparente garante área tocável ≥ 44
 * (D-03: `hitSlop` não é confiável no web).
 */
export default function ProfileHeaderButton({ avatarUri, size = 44, style, onPress, onColor = false }: Props) {
    const { colors } = useMGTheme()
    const user = useAuthStore((state) => state.user)

    const initial = user?.name?.charAt(0).toUpperCase() ?? '?'
    const dimensions = { width: size, height: size, borderRadius: size / 2 }
    const touchPad = Math.max(0, Math.ceil((control.touch - size) / 2))
    const textColor = onColor ? palette.text.primary : palette.action.link

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil"
            style={[{ padding: touchPad, margin: -touchPad }, style]}
        >
            {({ pressed }) => (
                <View
                    style={[
                        styles.base,
                        dimensions,
                        {
                            borderColor: onColor ? palette.surface.default : colors.border.subtle,
                            backgroundColor: pressed ? colors.surface.canvas : palette.surface.default,
                        },
                    ]}
                >
                    {avatarUri ? (
                        <Image source={{ uri: avatarUri }} style={dimensions} />
                    ) : (
                        <Text
                            style={[
                                styles.initial,
                                {
                                    color: textColor,
                                    fontSize: Math.round(size * 0.4),
                                    lineHeight: size - 2,
                                },
                            ]}
                        >
                            {initial}
                        </Text>
                    )}
                </View>
            )}
        </Pressable>
    )
}

const styles = StyleSheet.create({
    base: {
        overflow: 'hidden',
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    initial: {
        textAlign: 'center',
        fontFamily: fonts.display,
    },
})
