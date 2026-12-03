import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronLeft, Phone, Video as VideoIcon } from 'lucide-react-native'
import { space } from '../../constants/theme'
import { MGAvatar, MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

type Props = {
    name: string
    avatarUri?: string | null
    /** Contexto do atendimento (ex.: "Banho · sáb., 7/11") ou o papel do interlocutor. */
    status?: string
    onBack?: () => void
    onCall?: () => void
    onVideoCall?: () => void
}

/**
 * v1.1 (plano 056, quadro T-Chat): barra branca com borda inferior, voltar só com ícone,
 * avatar do interlocutor, nome e contexto. R8: avatar teal para profissional, cinza para tutor.
 */
export default function ChatHeader({ name, avatarUri, status, onBack, onCall, onVideoCall, avatarTone = 'pink' }: Props & { avatarTone?: 'pink' | 'teal' }) {
    const { colors, fonts } = useMGTheme()

    return (
        <View style={[styles.container, { borderBottomColor: colors.border.subtle, backgroundColor: colors.surface.default }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}>
                <ChevronLeft size={24} color={colors.text.primary} />
            </Pressable>

            <MGAvatar name={name} uri={avatarUri} size={40} tone={avatarTone} />

            <View style={styles.info}>
                <MGText variant="body" accessibilityRole="header" numberOfLines={1} style={{ fontFamily: fonts.bold, fontWeight: 'normal' }}>{name}</MGText>
                {!!status && (
                    <MGText variant="caption" color="secondary" numberOfLines={1}>{status}</MGText>
                )}
            </View>

            <View style={styles.actions}>
                {onVideoCall ? <Pressable accessibilityRole="button" accessibilityLabel="Chamada de vídeo" onPress={onVideoCall} style={styles.backBtn}>
                    <VideoIcon size={22} color={colors.action.primary} />
                </Pressable> : null}
                {onCall ? <Pressable accessibilityRole="button" accessibilityLabel="Ligar" onPress={onCall} style={styles.backBtn}>
                    <Phone size={20} color={colors.action.primary} />
                </Pressable> : null}
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 64,
        gap: space[2],
        paddingHorizontal: space[2],
        borderBottomWidth: 1,
    },
    backBtn: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    info: {
        flex: 1,
        minWidth: 0,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
})
