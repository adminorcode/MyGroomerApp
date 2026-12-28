import { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { MGButton, MGChip, MGIcon, MGText, MGTextField } from '../../design-system/components'
import { OptionCard, StepFooter } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { ProviderEditionStackParamList } from '../../navigation/types'
import { useServiceMenuDraft } from './ServiceMenuDraft'
import { SERVICE_SPECIES } from '../../utils/serviceSpecies'
import { NEED_SPECIES, offerTitle, parseMinutes, parseMoney, SIZE_LABELS, SizeKey, toggleSpecies, ValueKey, visibleKeys } from './serviceMenuModel'
import { moneyDisplay, moneyDraftFromEdit } from './inputMasks'
import ProviderSetupShell from './ProviderSetupShell'

type Props = {
  navigation: StackNavigationProp<ProviderEditionStackParamList, 'ServiceOfferEditor'>
  route: RouteProp<ProviderEditionStackParamList, 'ServiceOfferEditor'>
}

// AC-05: o ícone `dog` cresce com o porte.
const DOG_SIZE: Record<SizeKey, number> = { small: 16, medium: 20, large: 24 }

const VALUE_LABELS: Record<ValueKey, string> = { ...SIZE_LABELS, cat: 'Gato' }

function priceHint(dog: boolean, cat: boolean) {
  if (dog && cat) return 'Para cães, o valor segue o porte. Para gatos, é um só.'
  return cat ? 'Todo gato tem o mesmo preço e a mesma duração.' : 'O tutor vê o valor do porte do pet dele.'
}

export default function ServiceOfferEditorScreen({ navigation, route }: Props) {
  const { colors, space } = useMGTheme()
  const draft = useServiceMenuDraft()
  const offer = draft.state?.offers.find(item => item.key === route.params.draftKey)

  if (!offer || !draft.state) {
    return (
      <ProviderSetupShell
        title="Editar serviço"
        onBack={() => navigation.goBack()}
        illustration={false}
        footer={<StepFooter primaryLabel="Voltar ao cardápio" onPrimary={() => navigation.goBack()} />}
      >
        <MGText variant="body">Este serviço não está mais no cardápio.</MGText>
      </ProviderSetupShell>
    )
  }

  const title = offerTitle(offer)
  const selectedType = draft.state.types.find(type => type.id === offer.professional_type_id)
  const selectedCategory = draft.state.categories.find(category => category.id === offer.category_id)
  const keys = visibleKeys(offer.species)

  return (
    <ProviderSetupShell
      testID="service-offer-editor"
      title={offer.service_id || offer.id ? 'Editar serviço' : 'Novo serviço'}
      subtitle={offer.service_id || offer.id ? title : undefined}
      onBack={() => navigation.goBack()}
      illustration={false}
      footer={(
        <StepFooter
          testID="service-offer-footer"
          primaryLabel="Salvar serviço"
          onPrimary={() => navigation.goBack()}
        />
      )}
    >
      <Section title="Sobre o serviço">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <MGText variant="title">Serviço ativo</MGText>
            <MGText variant="caption" color="secondary">Aparece para o tutor na busca</MGText>
          </View>
          <Switch on={offer.is_active} label="Serviço ativo" onPress={() => draft.toggleOffer(offer.key)} />
        </View>
        <View style={{ gap: space[2] }}>
          <MGText variant="label">Tipo de atuação<MGText variant="label" color="error"> *</MGText></MGText>
          {draft.state.types.length === 0 ? (
            <MGText variant="bodySmall" color="secondary">
              Sua conta ainda não tem um tipo ativo. Um serviço ativo precisa de um tipo escolhido no cadastro.
            </MGText>
          ) : !selectedType ? (
            <MGText variant="bodySmall" color="secondary">Escolha um tipo da conta.</MGText>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {draft.state.types.map(type => (
              <MGChip
                key={type.id}
                label={type.name}
                variant="choice"
                accessibilityRole="radio"
                selected={offer.professional_type_id === type.id}
                onPress={() => draft.updateOffer(offer.key, {
                  professional_type_id: type.id,
                  professionalTypeName: type.name,
                })}
              />
            ))}
          </View>
        </View>
        {offer.service_id ? (
          <View style={{ gap: space[1] }}>
            <MGText variant="label">Nome do serviço</MGText>
            <MGText variant="body">{title}</MGText>
            {selectedCategory ? <MGText variant="caption" color="secondary">{selectedCategory.name}</MGText> : null}
          </View>
        ) : (
          <>
            <MGTextField
              compact
              label="Nome do serviço"
              value={offer.custom_name}
              onChangeText={text => draft.updateOffer(offer.key, { custom_name: text, name: text })}
              maxLength={120}
              required
            />
            <View style={{ gap: space[2] }}>
              <MGText variant="label">Categoria<MGText variant="label" color="error"> *</MGText></MGText>
              {!selectedCategory ? <MGText variant="bodySmall" color="secondary">Escolha a categoria do serviço.</MGText> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {draft.state.categories.map(category => (
                  <MGChip
                    key={category.id}
                    label={category.name}
                    variant="choice"
                    accessibilityRole="radio"
                    selected={offer.category_id === category.id}
                    onPress={() => draft.updateOffer(offer.key, { category_id: category.id })}
                  />
                ))}
              </View>
            </View>
          </>
        )}
        <MGTextField
          compact
          label="Descrição"
          value={offer.description}
          onChangeText={text => draft.updateOffer(offer.key, { description: text })}
          placeholder="Ex.: shampoo neutro, secagem com soprador e perfume opcional."
          required
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          style={{ minHeight: 88, paddingTop: space[2] }}
        />
      </Section>

      <Section title="Espécies atendidas" description="O serviço só aparece para tutores dessas espécies." required>
        <View style={{ gap: space[2] }}>
          <View testID="service-species" role="group" accessibilityLabel="Espécies atendidas" style={{ flexDirection: 'row', gap: space[2] }}>
            {SERVICE_SPECIES.map(option => (
              <OptionCard
                key={option.value}
                testID={`service-species-${option.value}`}
                accessibilityRole="checkbox"
                label={option.label}
                icon={option.value}
                selected={offer.species.includes(option.value)}
                onPress={() => draft.updateOffer(offer.key, { species: toggleSpecies(offer.species, option.value) })}
              />
            ))}
          </View>
          {keys.length === 0 ? <MGText variant="bodySmall" color="secondary">{NEED_SPECIES}</MGText> : null}
        </View>
      </Section>

      {keys.length > 0 ? (
        <Section title="Preço e duração" description={priceHint(offer.species.includes('dog'), offer.species.includes('cat'))}>
          {keys.map((size, index) => {
            const price = offer.prices[size]
            const duration = offer.durations[size]
            const priceParsed = parseMoney(price)
            const durationParsed = parseMinutes(duration)
            const lower = VALUE_LABELS[size].toLowerCase()
            return (
              <View
                key={size}
                style={{
                  gap: space[2],
                  paddingTop: index === 0 ? 0 : space[3],
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.state.disabledSurface,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  <View testID={size === 'cat' ? 'cat-value' : `dog-${size}`} style={{ width: 28, alignItems: 'center' }}>
                    <MGIcon name={size === 'cat' ? 'cat' : 'dog'} size={size === 'cat' ? 20 : DOG_SIZE[size]} color={colors.text.primary} />
                  </View>
                  <MGText variant="title">{VALUE_LABELS[size]}</MGText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <MGTextField
                      compact
                      label="Preço"
                      accessibilityLabel={`Preço ${lower}`}
                      value={moneyDisplay(price)}
                      onChangeText={text => draft.updateOffer(offer.key, {
                        prices: { ...offer.prices, [size]: moneyDraftFromEdit(price, text) },
                      })}
                      keyboardType="number-pad"
                      placeholder="R$ 0,00"
                      error={priceParsed.ok ? undefined : 'Maior que zero, até R$ 100.000,00'}
                      required
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <MGTextField
                      compact
                      label="Duração (min)"
                      accessibilityLabel={`Duração ${lower}`}
                      value={duration}
                      onChangeText={text => draft.updateOffer(offer.key, {
                        durations: { ...offer.durations, [size]: text.replace(/\D/g, '').slice(0, 3) },
                      })}
                      keyboardType="number-pad"
                      placeholder="40"
                      error={durationParsed.ok ? undefined : 'De 1 a 600 minutos'}
                      trailing={<MGIcon name="clock" size={16} color={colors.text.secondary} />}
                      required
                    />
                  </View>
                </View>
              </View>
            )
          })}
        </Section>
      ) : null}

      <MGText variant="caption" color="secondary">
        Salvar serviço mantém as alterações no cardápio. Salve o cardápio para publicá-las.
      </MGText>
      {/* Revisão UI (027): a remoção fica no fim do formulário, longe do CTA. */}
      {!offer.id ? (
        <MGButton
          label={`Remover ${title}`}
          variant="destructive"
          onPress={() => {
            draft.removeOffer(offer.key)
            navigation.goBack()
          }}
        />
      ) : null}
    </ProviderSetupShell>
  )
}

function Section({ title, description, required, children }: { title: string; description?: string; required?: boolean; children: ReactNode }) {
  const { colors, space, radius } = useMGTheme()
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ paddingHorizontal: space[1] }}>
        <MGText variant="title" accessibilityRole="header">{title}{required ? <MGText variant="title" color="error"> *</MGText> : null}</MGText>
        {description ? <MGText variant="caption" color="secondary">{description}</MGText> : null}
      </View>
      <View style={{ backgroundColor: colors.surface.default, borderWidth: 1, borderColor: colors.border.subtle, borderRadius: radius.lg, padding: space[4], gap: space[4] }}>
        {children}
      </View>
    </View>
  )
}

function Switch({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors, radius, space } = useMGTheme()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={onPress}
      style={{ minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: 44, height: 24, borderRadius: radius.pill, backgroundColor: on ? colors.text.primary : colors.border.control, justifyContent: 'center' }}>
        <View style={{ width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.surface.default, marginLeft: on ? space[5] + space[0.5] : space[0.5] }} />
      </View>
    </Pressable>
  )
}
