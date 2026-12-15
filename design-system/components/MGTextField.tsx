import { ReactNode, Ref, useCallback, useEffect, useRef, useState } from 'react'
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
  /** Recebe o TextInput: o react-hook-form usa para focar o primeiro campo com erro. */
  ref?: Ref<TextInput>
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
  selection,
  onChangeText,
  onSelectionChange,
  ref,
  ...props
}: MGTextFieldProps) {
  const { colors, space, textStyles, fonts } = useMGTheme()
  const [focused, setFocused] = useState(false)
  const disabled = editable === false
  // Keep the field controlled for the whole lifetime (RHF may start with undefined).
  const controlledValue = value ?? ''
  const metrics = control[size]
  const inputRef = useRef<TextInput>(null)
  const setInputRef = useCallback((node: TextInput | null) => {
    inputRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }, [ref])
  const caret = useMaskCaret(controlledValue, selection, onChangeText, onSelectionChange)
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
          ref={setInputRef}
          multiline={multiline}
          numberOfLines={tall ? numberOfLines : multiline ? 1 : undefined}
          value={controlledValue}
          selection={caret.selection}
          onChangeText={caret.onChangeText}
          onSelectionChange={caret.onSelectionChange}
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

type Selection = { start: number; end: number }

/**
 * Cursor em campo com máscara (074, Android).
 *
 * No Android, depois do `onChangeText`, o teclado ainda envia um `onSelectionChange` com a
 * posição do texto cru, sem a máscara. Se a tela aceita esse evento, o cursor volta uma casa
 * e o dígito seguinte entra antes do anterior ("51" vira "15").
 *
 * - Tela que controla o cursor (`selection`): os eventos que chegam depois de uma digitação
 *   são ignorados até o Android confirmar a posição que a tela pediu.
 * - Tela que só formata o valor: quando a pessoa digita no fim e a máscara muda o texto,
 *   o cursor vai para o fim do texto formatado.
 */
function useMaskCaret(
  value: string,
  selection: TextInputProps['selection'],
  onChangeText: TextInputProps['onChangeText'],
  onSelectionChange: TextInputProps['onSelectionChange'],
) {
  const [atEnd, setAtEnd] = useState<Selection>()
  const awaiting = useRef(false)
  const requested = useRef(selection)
  requested.current = selection
  const typedAtEnd = useRef<string | null>(null)

  useEffect(() => {
    const raw = typedAtEnd.current
    typedAtEnd.current = null
    // Só quando a máscara mudou o que foi digitado; campo sem máscara segue livre.
    if (selection === undefined && raw !== null && raw !== value) setAtEnd({ start: value.length, end: value.length })
  }, [value, selection])

  return {
    selection: selection ?? atEnd,
    onChangeText: (next: string) => {
      // Na primeira tecla a tela ainda não pediu posição: o que vale é ter quem controle o cursor.
      awaiting.current = onSelectionChange !== undefined
      let suffix = 0
      while (suffix < value.length && suffix < next.length && value[value.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++
      typedAtEnd.current = suffix === 0 ? next : null
      if (suffix > 0 && atEnd) setAtEnd(undefined)
      onChangeText?.(next)
    },
    onSelectionChange: (event: Parameters<NonNullable<TextInputProps['onSelectionChange']>>[0]) => {
      if (awaiting.current) {
        const target = requested.current
        const got = event.nativeEvent.selection
        if (!target || target.start !== got.start || (target.end ?? target.start) !== got.end) return
        awaiting.current = false
      }
      onSelectionChange?.(event)
    },
  }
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
