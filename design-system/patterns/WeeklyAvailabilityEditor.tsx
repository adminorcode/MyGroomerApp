import { Ref, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import MGIcon from '../components/MGIcon'
import MGIconButton from '../components/MGIconButton'
import MGText from '../components/MGText'
import MGTextField from '../components/MGTextField'
import { control } from '../tokens'
import { useMGTheme } from '../theme/useMGTheme'

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export type DayAvailability = {
  enabled: boolean
  start?: string
  end?: string
  breakStart?: string
  breakEnd?: string
}

const DAYS: { key: WeekdayKey; label: string; name: string; title: string }[] = [
  { key: 'mon', label: 'Seg', name: 'segunda-feira', title: 'Segunda-feira' },
  { key: 'tue', label: 'Ter', name: 'terça-feira', title: 'Terça-feira' },
  { key: 'wed', label: 'Qua', name: 'quarta-feira', title: 'Quarta-feira' },
  { key: 'thu', label: 'Qui', name: 'quinta-feira', title: 'Quinta-feira' },
  { key: 'fri', label: 'Sex', name: 'sexta-feira', title: 'Sexta-feira' },
  { key: 'sat', label: 'Sáb', name: 'sábado', title: 'Sábado' },
  { key: 'sun', label: 'Dom', name: 'domingo', title: 'Domingo' },
]

/** Hora HH:MM na digitação (AC-mascara): só dígitos e os dois pontos depois da hora. */
export function maskClockInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

/**
 * D-03 (plano 057): a interface mostra "faixas", no máximo duas por dia. O modelo
 * continua com início, fim e intervalo: a faixa 1 vai de `start` a `breakStart`
 * (ou até `end` sem intervalo) e a faixa 2 de `breakEnd` a `end`.
 */
export function dayHasSecondRange(day: DayAvailability): boolean {
  return !!day.breakStart?.trim() || !!day.breakEnd?.trim()
}

export function dayRangesLabel(day: DayAvailability): string {
  if (!day.enabled) return 'Desligado'
  if (dayHasSecondRange(day)) {
    return `${day.start || '--:--'}–${day.breakStart || '--:--'} e ${day.breakEnd || '--:--'}–${day.end || '--:--'}`
  }
  return `${day.start || '--:--'}–${day.end || '--:--'}`
}

type Props = {
  value: Record<WeekdayKey, DayAvailability>
  onChange: (next: Record<WeekdayKey, DayAvailability>) => void
  issues?: Partial<Record<WeekdayKey, string>>
  focus: WeekdayKey
  onFocus: (key: WeekdayKey) => void
  anchorRef?: Ref<View>
}

/** Canvas G-WeeklyAvailability: dias de trabalho, o dia em foco com até duas faixas e o resumo da semana. */
export default function WeeklyAvailabilityEditor({ value, onChange, issues, focus, onFocus, anchorRef }: Props) {
  const { colors, space, radius, fonts, textStyles } = useMGTheme()
  const [copied, setCopied] = useState(false)
  const day = DAYS.find((item) => item.key === focus) ?? DAYS[0]
  const current = value[day.key]
  const issue = issues?.[day.key]
  const twoRanges = dayHasSecondRange(current)
  const others = DAYS.filter((item) => item.key !== day.key && value[item.key]?.enabled)
  const focusIndex = DAYS.findIndex((item) => item.key === day.key)
  const enabledDays = DAYS.filter((item) => value[item.key]?.enabled)

  const update = (key: WeekdayKey, patch: Partial<DayAvailability>) => {
    setCopied(false)
    onChange({ ...value, [key]: { ...value[key], ...patch } })
  }

  const toggle = (key: WeekdayKey) => {
    const currentDay = value[key]
    update(key, {
      enabled: !currentDay.enabled,
      start: currentDay.start || '09:00',
      end: currentDay.end || '18:00',
      breakStart: currentDay.breakStart ?? '',
      breakEnd: currentDay.breakEnd ?? '',
    })
  }

  const shift = (direction: -1 | 1) => {
    const next = DAYS[(focusIndex + direction + DAYS.length) % DAYS.length]
    onFocus(next.key)
  }

  const addRange = () => {
    // A faixa 1 termina onde terminava o dia; a faixa 2 começa vazia, com o exemplo no campo.
    update(day.key, { breakStart: current.end ?? '', breakEnd: '', end: '' })
  }

  const removeRange = (index: 0 | 1) => {
    if (!twoRanges) {
      update(day.key, { enabled: false })
      return
    }
    if (index === 1) update(day.key, { end: current.breakStart ?? '', breakStart: '', breakEnd: '' })
    else update(day.key, { start: current.breakEnd ?? '', breakStart: '', breakEnd: '' })
  }

  const copyToAll = () => {
    const source = value[day.key]
    const next = { ...value }
    for (const item of DAYS) {
      if (item.key === day.key || !value[item.key]?.enabled) continue
      next[item.key] = {
        ...value[item.key],
        start: source.start,
        end: source.end,
        breakStart: source.breakStart,
        breakEnd: source.breakEnd,
      }
    }
    onChange(next)
    setCopied(true)
  }

  const timeField = (label: string, accessibilityLabel: string, field: keyof Omit<DayAvailability, 'enabled'>, placeholder: string) => (
    <View style={styles.timeField}>
      <MGTextField
        compact
        hideLabel
        label={label}
        accessibilityLabel={accessibilityLabel}
        value={(current[field] as string | undefined) ?? ''}
        onChangeText={(text) => update(day.key, { [field]: maskClockInput(text) })}
        placeholder={placeholder}
        keyboardType="number-pad"
        autoCapitalize="none"
        maxLength={5}
        style={{ fontVariant: ['tabular-nums'] }}
      />
    </View>
  )

  const rangeRow = (index: 0 | 1) => {
    const ordinal = index === 0 ? '1' : '2'
    const startField = index === 0 ? 'start' : 'breakEnd'
    const endField = index === 0 ? (twoRanges ? 'breakStart' : 'end') : 'end'
    // Os rótulos da faixa 1 são os de antes ("Início de", "Fim de"): specs e leitores continuam iguais.
    const startLabel = index === 0 ? `Início de ${day.name}` : `Início da faixa 2 de ${day.name}`
    const endLabel = index === 0 ? `Fim de ${day.name}` : `Fim da faixa 2 de ${day.name}`
    return (
      <View key={ordinal} style={[styles.range, { gap: space[2] }]}>
        {timeField(`Início da faixa ${ordinal}`, startLabel, startField, index === 0 ? '08:00' : '13:30')}
        <MGText variant="bodySmall" color="secondary">até</MGText>
        {timeField(`Fim da faixa ${ordinal}`, endLabel, endField, index === 0 ? '12:00' : '18:00')}
        <MGIconButton
          accessibilityLabel={twoRanges ? `Remover faixa ${ordinal} de ${day.name}` : `Desligar ${day.name}`}
          icon={<MGIcon name="trash-2" size={18} color={colors.text.secondary} />}
          onPress={() => removeRange(index)}
        />
      </View>
    )
  }

  return (
    <View style={{ gap: space[5] }}>
      <View style={{ gap: space[3] }}>
        <MGText variant="label">Dias de trabalho<MGText variant="label" color="error"> *</MGText></MGText>
        <View style={[styles.days, { gap: space[1] }]}>
          {DAYS.map((item) => {
            const enabled = !!value[item.key]?.enabled
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${enabled ? 'ligado' : 'desligado'}`}
                accessibilityState={{ selected: enabled }}
                aria-pressed={enabled}
                onPress={() => {
                  toggle(item.key)
                  onFocus(item.key)
                }}
                style={styles.dayHit}
              >
                <View
                  style={[
                    styles.dayPill,
                    {
                      borderRadius: radius.pill,
                      borderWidth: enabled ? 2 : 1,
                      borderColor: enabled ? colors.text.primary : colors.border.subtle,
                      backgroundColor: colors.surface.default,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: enabled ? colors.text.primary : colors.text.secondary,
                      fontFamily: enabled ? fonts.extrabold : fonts.semibold,
                      fontWeight: 'normal',
                      fontSize: textStyles.caption.fontSize + 1,
                    }}
                  >
                    {item.label}
                  </Text>
                </View>
              </Pressable>
            )
          })}
        </View>
      </View>

      <View
        ref={anchorRef}
        collapsable={false}
        style={{ backgroundColor: colors.surface.default, borderWidth: 1, borderColor: colors.border.subtle, borderRadius: radius.lg, padding: space[4], gap: space[3] }}
      >
        <View style={[styles.head, { gap: space[2] }]}>
          <View style={styles.headText}>
            <MGText variant="caption" color="secondary">Horário de</MGText>
            <Text style={{ color: colors.text.primary, fontFamily: fonts.extrabold, fontWeight: 'normal', fontSize: textStyles.title.fontSize, lineHeight: textStyles.title.lineHeight }}>
              {day.title}
            </Text>
          </View>
          <View style={[styles.head, { gap: space[1] }]}>
            <MGIconButton accessibilityLabel="Dia anterior" variant="outline" icon={<MGIcon name="chevron-left" size={18} color={colors.text.primary} />} onPress={() => shift(-1)} />
            <MGIconButton accessibilityLabel="Próximo dia" variant="outline" icon={<MGIcon name="chevron-right" size={18} color={colors.text.primary} />} onPress={() => shift(1)} />
          </View>
        </View>

        {current.enabled ? (
          <View style={{ gap: space[2] }}>
            {rangeRow(0)}
            {twoRanges ? rangeRow(1) : null}
            {issue ? (
              <View nativeID="availability-day-card" style={[styles.head, { gap: space[1] }]}>
                <MGIcon name="circle-alert" size={16} color={colors.feedback.error} />
                <MGText variant="bodySmall" color="error" accessibilityRole="alert" style={styles.headText}>{issue}</MGText>
              </View>
            ) : null}
            <View style={[styles.links, { columnGap: space[4], rowGap: space[1] }]}>
              {!twoRanges ? (
                <LinkAction icon="plus" label="Adicionar faixa" onPress={addRange} />
              ) : null}
              <LinkAction
                icon="repeat"
                label="Copiar para todos"
                accessibilityLabel={`Copiar as faixas de ${day.name} para os outros dias ligados`}
                disabled={others.length === 0}
                onPress={copyToAll}
              />
            </View>
            {copied ? (
              <MGText variant="caption" color="success" accessibilityRole="alert">Faixas copiadas para os outros dias ligados.</MGText>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: space[2] }}>
            <MGText variant="body" color="secondary">Dia desligado não oferece horário.</MGText>
            <LinkAction icon="plus" label={`Ligar ${day.name}`} onPress={() => toggle(day.key)} />
          </View>
        )}
      </View>

      {enabledDays.length > 0 ? (
        <View style={{ gap: space[2] }}>
          <MGText variant="label">Resumo da semana</MGText>
          <View style={{ borderWidth: 1, borderColor: colors.border.subtle, borderRadius: radius.lg, overflow: 'hidden' }}>
            {enabledDays.map((item, index) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`Editar ${item.name}: ${dayRangesLabel(value[item.key])}`}
                onPress={() => onFocus(item.key)}
                style={({ pressed }) => [
                  styles.summaryRow,
                  {
                    minHeight: control.touch,
                    paddingHorizontal: space[3],
                    gap: space[2],
                    backgroundColor: pressed || item.key === day.key ? colors.surface.canvas : colors.surface.default,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: colors.border.subtle,
                  },
                ]}
              >
                <MGText variant="label" style={styles.summaryDay}>{item.title}</MGText>
                <MGText variant="bodySmall" color={issues?.[item.key] ? 'error' : 'secondary'} style={styles.headText}>
                  {dayRangesLabel(value[item.key])}
                </MGText>
                <MGIcon name="chevron-right" size={16} color={colors.text.secondary} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function LinkAction({ icon, label, accessibilityLabel, disabled = false, onPress }: {
  icon: 'plus' | 'repeat'
  label: string
  accessibilityLabel?: string
  disabled?: boolean
  onPress: () => void
}) {
  const { colors, space } = useMGTheme()
  const color = disabled ? colors.state.disabledText : colors.action.link
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.link, { minHeight: control.touch, gap: space[1.5] }]}
    >
      <MGIcon name={icon} size={16} color={color} />
      <MGText variant="label" style={{ color }}>{label}</MGText>
    </Pressable>
  )
}

export function emptyWeeklyAvailability(): Record<WeekdayKey, DayAvailability> {
  return {
    mon: { enabled: false },
    tue: { enabled: false },
    wed: { enabled: false },
    thu: { enabled: false },
    fri: { enabled: false },
    sat: { enabled: false },
    sun: { enabled: false },
  }
}

const styles = StyleSheet.create({
  days: {
    flexDirection: 'row',
  },
  dayHit: {
    flex: 1,
    minWidth: 0,
    minHeight: control.touch,
    justifyContent: 'center',
  },
  dayPill: {
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headText: {
    flex: 1,
    minWidth: 0,
  },
  range: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeField: {
    flex: 1,
    minWidth: 0,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryDay: {
    width: 104,
  },
})
