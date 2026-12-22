import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { MGButton, MGChip, MGText, MGTextField } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useAreaSuggestions } from '../../hooks/useProviders'
import { AreaSuggestion, FAR_AREA_KM, ServiceAreaItem, areaKey, areaLabel, straightDistanceKm } from '../../utils/serviceArea'
import { getErrorMessage } from '../../utils/error'
import { FieldOptions, FieldWait } from './FieldMenu'

type Props = {
  mode: ServiceAreaItem['mode']
  title: string
  description: string
  fieldLabel: string
  emptyText: string
  /** As duas listas: um lugar não pode estar incluído e excluído ao mesmo tempo. */
  items: ServiceAreaItem[]
  /** Ponto atual da base, mesmo ainda não salvo. Sem ele não dá para medir a distância. */
  base: { latitude: number, longitude: number } | null
  onAdd: (item: ServiceAreaItem) => void
  onRemove: (item: ServiceAreaItem) => void
  /** Há um lugar distante esperando confirmação. */
  onPendingChange: (pending: boolean) => void
  testID: string
}

/** Plano 038: busca de bairro ou cidade por sugestão e lista de itens escolhidos. */
export default function ServiceAreaPicker({ mode, title, description, fieldLabel, emptyText, items, base, onAdd, onRemove, onPendingChange, testID }: Props) {
  const { colors, radius, space } = useMGTheme()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [far, setFar] = useState<{ item: AreaSuggestion, km: number } | null>(null)
  const [open, setOpen] = useState(false)
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const typed = text.trim()

  useEffect(() => {
    const handle = setTimeout(() => setQuery(typed), 300)
    return () => clearTimeout(handle)
  }, [typed])

  const hold = () => {
    if (closing.current) clearTimeout(closing.current)
    closing.current = null
  }
  const release = () => {
    hold()
    closing.current = setTimeout(() => setOpen(false), 250)
  }
  useEffect(() => hold, [])

  const pending = far != null
  const report = useRef(onPendingChange)
  report.current = onPendingChange
  useEffect(() => {
    if (!pending) return
    report.current(true)
    return () => report.current(false)
  }, [pending])

  const searching = typed.length >= 3 && base != null && !far
  const suggestions = useAreaSuggestions(query, base, searching && query === typed)
  const waiting = searching && (query !== typed || suggestions.isFetching)
  const failed = searching && !waiting && suggestions.isError
  const found = (suggestions.data ?? []).filter(item => mode === 'include' || item.kind === 'district')
  const chosen = new Set(items.map(areaKey))
  const options = searching && !waiting && !failed ? found.filter(item => !chosen.has(areaKey(item))) : []
  const nothing = searching && !waiting && suggestions.isSuccess && options.length === 0
  const listOpen = open && options.length > 0
  const mine = items.filter(item => item.mode === mode)

  const add = (item: AreaSuggestion) => {
    // A outra lista pode ter recebido o lugar durante a confirmação: o texto fica e o campo explica.
    if (chosen.has(areaKey(item))) {
      setFar(null)
      return
    }
    const { kind, name, city, state } = item
    onAdd({ kind, name, city, state, mode })
    setFar(null)
    setText('')
    setQuery('')
  }

  const choose = (item: AreaSuggestion) => {
    hold()
    setOpen(false)
    const km = base ? straightDistanceKm(base, item) : 0
    if (km > FAR_AREA_KM) setFar({ item, km: Math.round(km) })
    else add(item)
  }

  const helper = base == null
    ? 'Informe o endereço-base para buscar.'
    : typed.length > 0 && typed.length < 3
      ? 'Digite ao menos 3 letras.'
      : !nothing
        ? undefined
        : found.length > 0
          ? 'Este lugar já está nas suas listas.'
          : mode === 'include' ? 'Nenhum bairro ou cidade encontrado.' : 'Nenhum bairro encontrado.'

  return (
    <View testID={testID} style={{ gap: space[2], zIndex: open ? 2 : 0 }}>
      <View style={{ gap: space[0.5] }}>
        <MGText variant="label" accessibilityRole="header">{title}</MGText>
        <MGText variant="caption" color="secondary">{description}</MGText>
      </View>
      <MGTextField
        compact
        hideLabel
        icon="search"
        label={fieldLabel}
        placeholder={mode === 'include' ? 'Buscar bairro ou cidade' : 'Buscar bairro'}
        role="combobox"
        aria-expanded={listOpen}
        accessibilityState={{ expanded: listOpen }}
        value={text}
        onChangeText={value => {
          setText(value)
          setFar(null)
          setOpen(true)
        }}
        onFocus={() => {
          hold()
          setOpen(true)
        }}
        onBlur={release}
        editable={base != null}
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={100}
        error={failed ? getErrorMessage(suggestions.error) : undefined}
        helperText={helper}
        menu={open && waiting ? (
          <FieldWait label="Buscando bairros e cidades" />
        ) : listOpen ? (
          <FieldOptions
            onDismiss={() => setOpen(false)}
            onHold={hold}
            onRelease={release}
            options={options.map(item => ({
              key: areaKey(item),
              label: areaLabel(item),
              caption: item.kind === 'city' ? 'Cidade inteira' : 'Bairro',
              accessibilityLabel: `${areaLabel(item)}, ${item.kind === 'city' ? 'cidade inteira' : 'bairro'}`,
              onPress: () => choose(item),
            }))}
          />
        ) : null}
      />
      {failed ? (
        <View style={{ alignItems: 'flex-start' }}>
        <MGButton
          label="Tentar de novo"
          variant="secondary"
          size="sm"
          fullWidth={false}
          onPress={() => {
            hold()
            setOpen(true)
            void suggestions.refetch()
          }}
        />
        </View>
      ) : null}

      {far ? (
        <View
          testID={`${testID}-far`}
          role="alert"
          style={{ gap: space[3], padding: space[3], borderRadius: radius.md, backgroundColor: colors.feedback.warningSurface }}
        >
          <MGText variant="bodySmall">
            {`${areaLabel(far.item)} fica a cerca de ${far.km} km do seu endereço-base, em linha reta. Quer adicionar mesmo assim?`}
          </MGText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            <MGButton label="Cancelar" variant="secondary" size="sm" fullWidth={false} onPress={() => { setFar(null); setText('') }} />
            <MGButton
              label="Adicionar"
              accessibilityLabel={`Adicionar ${areaLabel(far.item)}`}
              size="sm"
              fullWidth={false}
              onPress={() => add(far.item)}
            />
          </View>
        </View>
      ) : null}

      {mine.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {mine.map(item => (
            <MGChip
              key={areaKey(item)}
              label={areaLabel(item)}
              accessibilityLabel={`Remover ${areaLabel(item)}`}
              removable
              onPress={() => onRemove(item)}
            />
          ))}
        </View>
      ) : (
        <MGText variant="caption" color="secondary">{emptyText}</MGText>
      )}
    </View>
  )
}
