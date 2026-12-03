import { useState } from "react";
import { StyleSheet, Text, TextInputProps, TouchableOpacity, View } from "react-native";
import { radius, fonts, space, textStyles } from "../../constants/theme";
import {Eye, EyeClosed} from 'lucide-react-native'
import PhoneInput, { PhoneInputProps } from "react-native-phone-number-input";
import { MGTheme, useMGTheme } from '../../design-system/theme/useMGTheme'
import MGTextField, { MG_FIELD_HEIGHT } from "../../design-system/components/MGTextField";

export type InputProps = TextInputProps & {
    label: string
    error?: string
}

export type BoamePhoneInputProps = PhoneInputProps & {
    label: string
    error?: string
    onChangeFormattedText: (text: string) => void
}

function fieldBorder(colors: MGTheme['colors'], error: string | undefined, focused: boolean) {
    if (error) return colors.feedback.error
    if (focused) return colors.focus.ring
    return colors.border.control
}

export function BoamePhoneInput({label, error, onChangeFormattedText, textInputProps, ...props}: BoamePhoneInputProps) {
    const { colors } = useMGTheme();
    const [focused, setFocused] = useState(false);
    return (
        <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.text.primary }]}>{label}</Text>
            <PhoneInput
                {...props}
                defaultCode="BR"
                layout="first"
                placeholder="Digite seu telefone"
                onChangeFormattedText={onChangeFormattedText}
                containerStyle={{...styles.phoneContainer, borderColor: fieldBorder(colors, error, focused), backgroundColor: colors.surface.default}}
                textContainerStyle={{...styles.phoneTextContainer, backgroundColor: colors.surface.default}}
                textInputStyle={{...styles.phoneTextInput, color: colors.text.primary, backgroundColor: colors.surface.default}}
                codeTextStyle={{...styles.phoneCodeText, color: colors.text.primary}}
                textInputProps={{
                    accessibilityLabel: label,
                    placeholderTextColor: colors.text.secondary,
                    ...textInputProps,
                    onFocus: (event) => { setFocused(true); textInputProps?.onFocus?.(event) },
                    onBlur: (event) => { setFocused(false); textInputProps?.onBlur?.(event) },
                }}
                flagButtonStyle={styles.flagHidden}
            />
            {error && <Text style={[styles.error, { color: colors.feedback.error }]}>{error}</Text>}
        </View>
    )
}

/** @deprecated Prefer MGTextField from design-system/components for new UI. */
export default function BoameInput({ label, error, style, ...props }: InputProps) {
    return <MGTextField label={label} error={error} style={style} {...props} />
}

export function ToggleInput({label, error, style, value, ...props}: InputProps) {
    const [showPassword, setShowPassword] = useState(false);
    const { colors } = useMGTheme();
    return (
        <MGTextField
            {...props}
            label={label}
            error={error}
            style={style}
            value={value}
            secureTextEntry={!showPassword}
            trailing={(
                <TouchableOpacity
                    style={styles.togglePassword}
                    onPress={() => setShowPassword(prev => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                    {showPassword
                        ? <EyeClosed color={colors.action.primary} size={20} />
                        : <Eye color={colors.action.primary} size={20} />
                    }
                </TouchableOpacity>
            )}
        />
    )
}




const styles = StyleSheet.create({
    fieldGroup: {
        marginBottom: space[4],
    },
    label: {
        fontSize: textStyles.label.fontSize,
        lineHeight: textStyles.label.lineHeight,
        fontFamily: fonts.semibold,
        marginBottom: space[2],
    },
    togglePassword: {
        height: MG_FIELD_HEIGHT,
        justifyContent: 'center',
        paddingLeft: space[2],
    },
    error: {
        fontSize: textStyles.caption.fontSize,
        lineHeight: textStyles.caption.lineHeight,
        marginTop: space[1],
    },

    phoneContainer: {
        width: '100%',
        borderWidth: 2,
        borderRadius: radius.md,
        height: MG_FIELD_HEIGHT,
        minHeight: MG_FIELD_HEIGHT,
        maxHeight: MG_FIELD_HEIGHT,
    },
    phoneTextContainer: {
        borderRadius: radius.md,
        paddingVertical: 0,
        height: MG_FIELD_HEIGHT,
    },
    phoneTextInput: {
        fontFamily: fonts.regular,
        fontSize: textStyles.body.fontSize,
        height: MG_FIELD_HEIGHT,
        minHeight: MG_FIELD_HEIGHT,
        maxHeight: MG_FIELD_HEIGHT,
        paddingVertical: 0,
    },
    phoneCodeText: {
        fontFamily: fonts.regular,
        fontSize: textStyles.body.fontSize,
    },
    flagHidden: {
        width: 0,
        // opacity: 0,
    },
})