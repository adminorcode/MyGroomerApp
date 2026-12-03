import { Pressable, StyleSheet, View } from 'react-native'
import { SendHorizontal } from 'lucide-react-native'
import { MGTextField } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

type Props = {
    value: string
    onChangeText: (text: string) => void
    onSend: () => void
    disabled?: boolean
}

/** v1.1 (quadro T-Chat): campo em pílula de 44 e botão de enviar redondo de 44 em action.primary. */
export default function ChatInputBar({ value, onChangeText, onSend, disabled }: Props) {
    const { colors } = useMGTheme()
    const hasText = value.trim().length > 0
    const inactive = Boolean(disabled || !hasText)

    return (
        <View style={styles.container}>
            <View style={styles.field}>
                <MGTextField
                    label="Mensagem"
                    hideLabel
                    compact
                    placeholder="Escreva uma mensagem"
                    value={value}
                    onChangeText={onChangeText}
                    editable={!disabled}
                    multiline
                    numberOfLines={1}
                    style={styles.input}
                />
            </View>

            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar mensagem"
                onPress={hasText ? onSend : undefined}
                disabled={inactive}
                accessibilityState={{ disabled: inactive }}
                style={({ pressed }) => [
                    styles.sendBtn,
                    {
                        backgroundColor: inactive
                            ? colors.state.disabledSurface
                            : pressed
                              ? colors.action.primaryPressed
                              : colors.action.primary,
                    },
                ]}
            >
                <SendHorizontal size={20} color={inactive ? colors.state.disabledText : colors.text.inverse} />
            </Pressable>
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
    },
    field: {
        flex: 1,
    },
    input: {
        minHeight: 44,
        maxHeight: 120,
        borderRadius: 22,
        paddingLeft: 16,
        paddingRight: 16,
        paddingVertical: 10,
        lineHeight: 22,
    },
    sendBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
})
