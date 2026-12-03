import { ReactNode, useRef, useState } from 'react'
import { Pressable, StyleSheet, TextInput, TextInputProps, TextStyle, View } from 'react-native'
import MGIcon, { MGIconName } from './MGIcon'
import MGText from './MGText'
import { control, type MGControlSize } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

// O foco é indicado pela borda de 2 px em `focus.ring`; o contorno nativo do navegador não entra.
// outlineStyle é propriedade só do RN-Web: o cast evita o tipo nativo de TextStyle.
const WEB_FOCUS_RESET = { outlineStyle: 'none' } as unknown as TextStyle

/** Altura do campo padrão (control.md, D-03). Mantido para os wrappers legados. */
export const MG_FIELD_HEIGHT = control.md.height

export type MGTextFieldProps = TextInputProps & {
  label: string
  error?: string
  helperText?: string
  required?: boolean
  menu?: ReactNode
  trailing?: ReactNode
  compact?: boolean
  hideLabel?: boolean
  icon?: MGIconName
  /** sm 32 · md 44 (padrão) · lg 48. */
  size?: MGControlSize
}

export default function MGTextField({
  label,
  error,
  helperText,
  required = false,
  menu,
  trailing,
  compact = false,
  hideLabel = false,
  icon,
  size = 'md',
  accessibilityLabel: accessibilityLabelProp,
  style,
  editable = true,
  onFocus,
  onBlur,
  value,
  defaultValue: _defaultValue,
  accessibilityState,
  multiline = false,
  numberOfLines,
  textAlignVertical,
  ...props
}: MGTextFieldProps) {
  const { colors, space, textStyles, fonts } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const disabled = editable === false
  // Keep the field controlled for the whole lifetime (RHF may start with undefined).
  const controlledValue = value ?? ''
  const metrics = control[size]
  const inputRef = useRef<TextInput>(null)
  // Campo sm (32) ganha padding transparente que também foca o campo: área tocável ≥ 44.
  const touchPad = Math.max(0, Math.ceil((control.touch - metrics.height) / 2))
  // Only the sm field needs an outer touch area. A disabled Pressable renders
  // aria-disabled on web and would mark an editable input as disabled.
  const padsTouch = touchPad > 0 && !disabled
  const TouchWrap = (padsTouch ? Pressable : View) as React.ComponentType<any>
  const touchTestID = props.testID ? `${props.testID}-touch` : undefined

  // Repouso: 1 px `border.control` (3,59:1). Foco e erro: 2 px, sem deslocar o texto.
  const strong = Boolean(error) || focused
  const borderWidth = strong ? 2 : 1
  const borderColor = error
    ? colors.feedback.error
    : focused
      ? colors.focus.ring
      : colors.border.control

  // Campo comum: uma linha, texto e placeholder no centro. Área alta só quando a tela pede.
  const flat = StyleSheet.flatten(style)
  const askedHeight = typeof flat?.minHeight === 'number'
    ? flat.minHeight
    : typeof flat?.height === 'number'
      ? flat.height
      : undefined
  // Área de texto fica fora da altura padrão. Outro tamanho de linha só entra se a tela pedir height ou minHeight.
  const tall = multiline || textAlignVertical === 'top' || (numberOfLines ?? 1) > 1 || (askedHeight ?? 0) >= 80
  const box = !tall && askedHeight ? askedHeight : metrics.height
  const type = size === 'sm' ? textStyles.bodySmall : textStyles.body
  const lineHeight = type.lineHeight
  const verticalPad = Math.max(0, Math.floor((box - 2 * borderWidth - lineHeight) / 2))
  const horizontal = space[3] - (borderWidth - 1)
  const leadingPad = space[6] + space[3]

  return (
    <View style={[styles.fieldGroup, { marginBottom: compact ? 0 : space[4], zIndex: menu ? 2 : 0 }]}>
      {hideLabel ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[1] }}>
          {icon ? <MGIcon name={icon} size={18} color={colors.text.secondary} /> : null}
          <MGText variant="label" numberOfLines={compact ? 1 : undefined} style={{ flexShrink: 1 }}>
            {required ? `${label} *` : label}
          </MGText>
        </View>
      )}
      <TouchWrap
        testID={touchTestID}
        accessible={false}
        focusable={false}
        {...(padsTouch ? { onPress: () => inputRef.current?.focus() } : {})}
        style={{ paddingVertical: touchPad, marginVertical: -touchPad }}
      >
      <View style={styles.inputSlot}>
        {hideLabel && icon ? (
          <View style={[styles.leading, { left: space[3], height: box }]} pointerEvents="none">
            <MGIcon name={icon} size={18} color={colors.text.secondary} />
          </View>
        ) : null}
        <TextInput
          {...props}
          ref={inputRef}
          multiline={multiline}
          numberOfLines={tall ? numberOfLines : multiline ? 1 : undefined}
          value={controlledValue}
          editable={editable}
          accessibilityLabel={accessibilityLabelProp ?? label}
          accessibilityState={{ disabled, ...accessibilityState }}
          aria-disabled={disabled}
          aria-invalid={error ? true : undefined}
          onFocus={(event) => {
            setFocused(true)
            onFocus?.(event)
          }}
          onBlur={(event) => {
            setFocused(false)
            onBlur?.(event)
          }}
          placeholderTextColor={colors.text.secondary}
          style={[
            WEB_FOCUS_RESET,
            {
              borderWidth,
              borderRadius: metrics.radius,
              paddingHorizontal: horizontal,
              paddingLeft: hideLabel && icon ? leadingPad - (borderWidth - 1) : horizontal,
              paddingRight: trailing ? space[6] + space[2] - (borderWidth - 1) : horizontal,
              fontSize: type.fontSize,
              lineHeight: tall ? undefined : lineHeight,
              fontFamily: fonts.regular,
              fontWeight: '400',
              textAlignVertical: tall ? 'top' : 'center',
              includeFontPadding: false,
              borderColor,
              backgroundColor: disabled ? colors.state.disabledSurface : colors.surface.default,
              color: disabled ? colors.state.disabledText : colors.text.primary,
            },
            style,
            tall ? null : {
              paddingTop: verticalPad,
              paddingBottom: verticalPad,
              minHeight: box,
              maxHeight: box,
              height: box,
              flexGrow: 0,
            },
          ]}
        />
        {trailing ? <View style={[styles.trailing, { right: space[3], height: box }]} pointerEvents="box-none">{trailing}</View> : null}
        {menu ? <View style={[styles.menu, { marginTop: space[1] }]}>{menu}</View> : null}
      </View>
      </TouchWrap>
      {error ? (
        <View accessibilityRole="alert" style={[styles.message, { gap: space[1], marginTop: space[1] }]}>
          <MGIcon name="circle-alert" size={14} color={colors.feedback.error} />
          <MGText variant="caption" color="error" style={{ flexShrink: 1 }}>
            {error}
          </MGText>
        </View>
      ) : helperText ? (
        <MGText variant="caption" color="secondary" style={{ marginTop: space[1] }}>
          {helperText}
        </MGText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  fieldGroup: {},
  inputSlot: {
    position: 'relative',
    zIndex: 1,
  },
  trailing: {
    position: 'absolute',
    top: 0,
    justifyContent: 'center',
  },
  leading: {
    position: 'absolute',
    top: 0,
    justifyContent: 'center',
    zIndex: 1,
  },
  menu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    zIndex: 2,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
  },
})
