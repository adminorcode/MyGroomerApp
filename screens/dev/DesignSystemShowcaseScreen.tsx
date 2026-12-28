import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import {
  MGAvatar,
  MGBadge,
  MGButton,
  MGCard,
  MGChip,
  MGDisclosure,
  MGDivider,
  MGEmptyState,
  MGErrorState,
  MGIcon,
  MGIconButton,
  MGScreen,
  MGText,
  MGTextField,
} from '../../design-system/components'
import {
  AgendaAppointmentCard,
  BandSheet,
  BookingStatusBadge,
  BookingSummary,
  CheckboxRow,
  GroomerSearchCard,
  MilestoneHeader,
  OnboardingStepper,
  OptionCard,
  PetCard,
  ServiceEditorCard,
  StepFooter,
  StepProgress,
  SuccessHero,
  TimeSlotPicker,
} from '../../design-system/patterns'
import { BookingStatus } from '../../types/booking.types'
import { Pet } from '../../types/pet.types'
import { ProfileStackParamList } from '../../navigation/types'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import MGArtwork from '../../design-system/components/MGArtwork'
import type { MGControlSize } from '../../design-system/tokens'

const SAMPLE_PET: Pet = {
  id: 'showcase-pet',
  owner_id: 'showcase',
  name: 'Luna',
  species: 'dog',
  breed: 'SRD',
  size: 'medium',
  age_years: 3,
  photo_url: null,
  photo_id: null,
  has_photo: false,
  weight_kg: 8.5,
  vaccination_status: 'up_to_date',
  care: { nothing_to_report: false, items: [{ kind: 'dryer_stress', detail: 'Soprador no mínimo' }] },
}

const SAMPLE_ROWS = [
  { label: 'Pet', value: 'Luna' },
  { label: 'Serviço', value: 'Banho e tosa' },
  { label: 'Groomer', value: 'Marina' },
]

const SIZES: MGControlSize[] = ['sm', 'md', 'lg']

type Props = {
  navigation: StackNavigationProp<ProfileStackParamList, 'DesignSystemShowcase'>
}

/**
 * Showcase v1.1 (plano 053, AC-07 e AC-09). Os `testID` viram `data-testid` no web
 * e são medidos por `e2e/design-system-foundation.mjs`.
 */
export default function DesignSystemShowcaseScreen({ navigation }: Props) {
  const { space, colors, radius, control } = useMGTheme()
  const [chipOn, setChipOn] = useState(true)
  const [panelOpen, setPanelOpen] = useState(false)
  const [field, setField] = useState('')
  const [size, setSize] = useState<'small' | 'medium'>('medium')
  const [allergy, setAllergy] = useState(true)
  const [allergyText, setAllergyText] = useState('')
  const [terms, setTerms] = useState(false)

  const swatches: { group: string; items: { name: string; value: string }[] }[] = [
    { group: 'Ação e link', items: [
      { name: 'action.primary', value: colors.action.primary },
      { name: 'action.primaryPressed', value: colors.action.primaryPressed },
      { name: 'action.link', value: colors.action.link },
      { name: 'focus.ring', value: colors.focus.ring },
    ] },
    { group: 'Superfícies', items: [
      { name: 'surface.canvas', value: colors.surface.canvas },
      { name: 'surface.default', value: colors.surface.default },
      { name: 'surface.band', value: colors.surface.band },
      { name: 'surface.supportSubtle', value: colors.surface.supportSubtle },
    ] },
    { group: 'Texto e apoio', items: [
      { name: 'text.primary', value: colors.text.primary },
      { name: 'text.secondary', value: colors.text.secondary },
      { name: 'support.default', value: colors.support.default },
      { name: 'support.strong', value: colors.support.strong },
    ] },
    { group: 'Bordas e desabilitado', items: [
      { name: 'border.subtle', value: colors.border.subtle },
      { name: 'border.control', value: colors.border.control },
      { name: 'state.disabledSurface', value: colors.state.disabledSurface },
      { name: 'state.disabledText', value: colors.state.disabledText },
    ] },
    { group: 'Feedback', items: [
      { name: 'feedback.success', value: colors.feedback.success },
      { name: 'feedback.warning', value: colors.feedback.warning },
      { name: 'feedback.error', value: colors.feedback.error },
      { name: 'feedback.info', value: colors.feedback.info },
    ] },
  ]

  const radii = [
    { name: 'none', value: radius.none, use: 'faixas' },
    { name: 'sm', value: radius.sm, use: 'badge, checkbox' },
    { name: 'md', value: radius.md, use: 'campo, chip' },
    { name: 'lg', value: radius.lg, use: 'card, botão lg' },
    { name: 'xl', value: radius.xl, use: 'topo de folha' },
    { name: 'pill', value: radius.pill, use: 'avatar' },
  ]

  const spaces = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12] as const

  return (
    <MGScreen scrollable>
      <View testID="ds-showcase" style={{ paddingTop: space[4], gap: space[4], paddingBottom: space[10] }}>
        <MGIconButton
          accessibilityLabel="Voltar"
          icon={<MGIcon name="arrow-left" />}
          onPress={() => navigation.goBack()}
          style={{ alignSelf: 'flex-start' }}
        />

        <MGText variant="display">Design System</MGText>
        <MGText variant="body" color="secondary">
          Showcase de desenvolvimento — fundações v1.1
        </MGText>

        <MGDivider />

        {/* Cores: um nome por valor (AC-01). */}
        <MGText variant="subheading">Cores</MGText>
        {swatches.map(({ group, items }) => (
          <View key={group} style={{ gap: space[2] }}>
            <MGText variant="label" color="secondary">{group}</MGText>
            <View style={styles.grid}>
              {items.map(({ name, value }) => (
                <View key={name} style={[styles.swatchCell, { gap: space[1] }]}>
                  <View
                    testID={`swatch-${name.replace('.', '-')}`}
                    style={{ height: space[10], backgroundColor: value, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border.subtle }}
                  />
                  <MGText variant="caption">{name}</MGText>
                  <MGText variant="caption" color="secondary">{value}</MGText>
                </View>
              ))}
            </View>
          </View>
        ))}

        <MGDivider />

        <MGText variant="subheading">Tipografia</MGText>
        <MGText testID="type-display" variant="display">Display</MGText>
        <MGText testID="type-heading" variant="heading">Heading</MGText>
        <MGText testID="type-subheading" variant="subheading">Subheading</MGText>
        <MGText testID="type-title" variant="title">Title</MGText>
        <MGText testID="type-body" variant="body">Corpo de texto padrão</MGText>
        <MGText testID="type-bodySmall" variant="bodySmall">Corpo pequeno</MGText>
        <MGText testID="type-label" variant="label">Rótulo</MGText>
        <MGText testID="type-caption" variant="caption" color="secondary">Caption secundário</MGText>
        <MGText testID="type-caption-caps" variant="caption" caps color="secondary">Caption caixa alta</MGText>
        <MGText testID="type-numeric" variant="numeric" color="support">R$ 120</MGText>
        <MGText testID="type-numeric-large" variant="numeric" large color="support">R$ 89</MGText>

        <MGDivider />

        <MGText variant="subheading">Raios</MGText>
        <View style={styles.grid}>
          {radii.map(({ name, value, use }) => (
            <View key={name} style={[styles.radiusCell, { gap: space[1] }]}>
              <View
                testID={`radius-${name}`}
                style={{ height: space[12], borderRadius: value, borderWidth: 2, borderColor: colors.action.primary, backgroundColor: colors.surface.band }}
              />
              <MGText variant="caption">{`${name} · ${value}`}</MGText>
              <MGText variant="caption" color="secondary">{use}</MGText>
            </View>
          ))}
        </View>

        <MGText variant="subheading">Espaçamento</MGText>
        <View style={{ gap: space[1] }}>
          {spaces.map((key) => (
            <View key={key} style={[styles.spaceRow, { gap: space[3] }]}>
              <MGText variant="caption" style={styles.spaceName}>{`space[${key}]`}</MGText>
              <MGText variant="caption" color="secondary" style={styles.spaceValue}>{`${space[key]} px`}</MGText>
              <View testID={`space-${key}`} style={{ width: space[key] * 4, height: space[2], borderRadius: radius.sm, backgroundColor: colors.action.primary }} />
            </View>
          ))}
        </View>

        <MGDivider />

        {/* Controles: sm 32 · md 44 · lg 48 visíveis, área tocável ≥ 44 (D-03). */}
        <MGText variant="subheading">Controles</MGText>
        <MGText variant="bodySmall" color="secondary">
          {`sm ${control.sm.height} · md ${control.md.height} (padrão) · lg ${control.lg.height}. Área tocável mínima ${control.touch} × ${control.touch}.`}
        </MGText>
        <MGText variant="label">Botões</MGText>
        {SIZES.map((key) => (
          <MGButton key={key} testID={`button-${key}`} size={key} label={`Primário ${key}`} onPress={() => undefined} />
        ))}
        <View style={[styles.row, { gap: space[2] }]}>
          {SIZES.map((key) => (
            <MGButton
              key={key}
              testID={`button-icon-${key}`}
              size={key}
              iconOnly
              variant="secondary"
              label={`Adicionar ${key}`}
              iconLeft={<MGIcon name="plus" size={18} color={colors.action.link} />}
              onPress={() => undefined}
            />
          ))}
        </View>
        <MGButton label="Primário" onPress={() => undefined} />
        <MGButton label="Secundário" variant="secondary" onPress={() => undefined} />
        <MGButton label="Terciário" variant="tertiary" onPress={() => undefined} />
        <MGButton label="Destrutivo" variant="destructive" onPress={() => undefined} />
        <MGButton label="Carregando" loading onPress={() => undefined} />
        <MGButton label="Desabilitado" disabled onPress={() => undefined} />

        <MGText variant="label">Campos</MGText>
        {SIZES.map((key) => (
          <MGTextField key={key} testID={`field-${key}`} size={key} label={`Campo ${key}`} value="" placeholder="Digite aqui" onChangeText={() => undefined} compact />
        ))}
        <MGTextField
          testID="field-focus"
          label="Nome do pet"
          value={field}
          onChangeText={setField}
          placeholder="Ex.: Luna"
          helperText="Use o nome pelo qual o profissional deve chamar o pet"
        />
        <MGTextField testID="field-error" label="Com erro" value="" error="Informe um valor válido" onChangeText={() => undefined} />
        <MGTextField testID="field-disabled" label="Desabilitado" value="Indisponível" editable={false} onChangeText={() => undefined} />

        <MGText variant="label">Chips e seleção (D-04)</MGText>
        <View style={[styles.row, { gap: space[2] }]}>
          {SIZES.map((key) => (
            <MGChip key={key} testID={`chip-${key}`} size={key} label={`Chip ${key}`} onPress={() => undefined} />
          ))}
        </View>
        <View style={[styles.row, { gap: space[2] }]}>
          <MGChip testID="chip-selected" label="Filtro" selected={chipOn} onPress={() => setChipOn((v) => !v)} />
          <MGChip testID="chip-unselected" label="Desligado" selected={false} onPress={() => undefined} />
          <MGChip label="Desabilitado" disabled />
        </View>

        <MGDivider />

        <MGText variant="subheading">Card, badge e painel</MGText>
        <MGCard testID="card-default">
          <MGText variant="title">Card padrão</MGText>
          <MGText variant="bodySmall" color="secondary">
            Superfície branca, raio lg e borda subtle
          </MGText>
        </MGCard>
        <MGCard variant="band">
          <MGText variant="title">Card destaque</MGText>
          <MGText variant="bodySmall" color="secondary">surface.band, nunca fundo de seleção</MGText>
        </MGCard>
        <View style={[styles.row, { gap: space[2] }]}>
          <MGBadge label="Pendente" tone="pending" />
          <MGBadge label="Confirmado" tone="confirmed" />
          <MGBadge label="Aguardando" tone="info" />
          <MGBadge label="Erro" tone="error" />
        </View>
        <MGButton
          label={panelOpen ? 'Fechar painel' : 'Abrir painel'}
          variant="secondary"
          fullWidth={false}
          onPress={() => setPanelOpen(open => !open)}
          accessibilityState={{ expanded: panelOpen }}
        />
        <MGDisclosure open={panelOpen}>
          <MGCard>
            <MGText variant="body">Painel com entrada curta. A altura não anima.</MGText>
          </MGCard>
        </MGDisclosure>

        <MGDivider />

        <MGText variant="subheading">Avatar e ícone</MGText>
        <View style={[styles.row, { gap: space[2] }]}>
          <MGAvatar name="Ana Tutor" kind="person" />
          <MGAvatar name="Luna" kind="pet" />
          <MGAvatar name="Marina" kind="person" tone="teal" />
          <MGIcon name="scissors" />
          <MGIcon name="paw-print" />
          <MGIcon name="house" />
          <MGIcon name="building-2" />
          <MGIcon name="locate-fixed" />
          <MGIcon name="map-pin" />
          <MGIcon name="dog" />
          <MGIcon name="cat" />
        </View>

        <MGDivider />

        {/* Os sete padrões v1.1 (escopo 7, AC-07). */}
        <MGText variant="subheading">Padrões v1.1</MGText>

        <MGText variant="label">StepProgress</MGText>
        <StepProgress testID="pattern-step-progress" current={2} total={5} label="Serviços" nextLabel="Local a seguir" />

        <MGText variant="label">StepFooter</MGText>
        <View style={[styles.frame, { borderColor: colors.border.subtle, borderRadius: radius.lg }]}>
          <StepFooter
            testID="pattern-step-footer"
            primaryLabel="Continuar"
            onPrimary={() => undefined}
            onBack={() => undefined}
            linkLabel="Salvar e terminar depois"
            onLink={() => undefined}
          />
        </View>

        <MGText variant="label">BandSheet</MGText>
        <View style={[styles.frame, styles.tall, { borderColor: colors.border.subtle, borderRadius: radius.lg }]}>
          <BandSheet
            testID="pattern-band-sheet"
            title="Criar minha conta"
            subtitle="Cuidado para o seu pet, sem sair de casa."
            onBack={() => undefined}
            illustration={<MGArtwork name="welcome" width={112} />}
          >
            <MGTextField label="Nome completo" value="" placeholder="Digite seu nome" onChangeText={() => undefined} compact />
          </BandSheet>
        </View>

        <MGText variant="label">MilestoneHeader</MGText>
        <View style={[styles.frame, { borderColor: colors.border.subtle, borderRadius: radius.lg }]}>
          <MilestoneHeader testID="pattern-milestone-header" title="Boas-vindas ao Tio de Pet" subtitle="Cuidado em casa, perto de você." mascotSize={120} />
        </View>

        <MGText variant="label">SuccessHero</MGText>
        <View style={[styles.frame, { borderColor: colors.border.subtle, borderRadius: radius.lg }]}>
          <SuccessHero testID="pattern-success-hero" title="Pedido enviado!" message="Avisamos você assim que o profissional confirmar o horário.">
            <MGButton label="Ver meus agendamentos" size="lg" onPress={() => undefined} />
          </SuccessHero>
        </View>

        <MGText variant="label">OptionCard</MGText>
        <View testID="pattern-option-card" style={[styles.row, styles.noWrap, { gap: space[2] }]}>
          <OptionCard testID="option-selected" layout="column" icon="dog" label="Médio" description="10 a 25 kg" selected={size === 'medium'} onPress={() => setSize('medium')} />
          <OptionCard testID="option-unselected" layout="column" icon="cat" label="Pequeno" description="até 10 kg" selected={size === 'small'} onPress={() => setSize('small')} />
        </View>

        <MGText variant="label">CheckboxRow</MGText>
        <View testID="pattern-checkbox-row">
          <CheckboxRow testID="checkbox-checked" label="Tem alergia" description="Conte ao profissional o que evitar." checked={allergy} onChange={setAllergy}>
            <MGTextField label="Quais alergias?" value={allergyText} onChangeText={setAllergyText} placeholder="Ex.: shampoo com perfume" compact />
          </CheckboxRow>
          <CheckboxRow testID="checkbox-unchecked" label="Aceito os termos" checked={terms} onChange={setTerms} />
        </View>

        <MGDivider />

        <MGText variant="subheading">Estados</MGText>
        <MGEmptyState
          title="Nenhum agendamento"
          illustration={<MGArtwork name="professional" width={96} />}
          description="Quando houver pedidos, eles aparecem aqui."
          actionLabel="Buscar profissional"
          onAction={() => undefined}
        />
        <MGErrorState message="Não foi possível carregar os dados." onRetry={() => undefined} />

        <MGDivider />

        <MGText variant="subheading">Padrões de domínio</MGText>
        <OnboardingStepper
          currentStepId="services"
          steps={[
            { id: 'profile', label: 'Cadastro' },
            { id: 'services', label: 'Serviços' },
            { id: 'area', label: 'Local' },
            { id: 'availability', label: 'Agenda' },
            { id: 'review', label: 'Revisão' },
          ]}
        />
        <PetCard pet={SAMPLE_PET} selected onEdit={() => undefined} />
        <GroomerSearchCard
          name="Marina Groomer"
          priceLabel="A partir de R$ 89"
          coverageLabel="Até 8 km"
          ratingLabel="4,8"
          onPress={() => undefined}
        />
        <TimeSlotPicker
          dateTimeLabel="qui., 30 de out. · 14:30"
          onPressDateTime={() => undefined}
          helperText="Slots da API entram aqui quando disponíveis"
        />
        <BookingSummary
          rows={SAMPLE_ROWS}
          totalLabel="Total estimado"
          totalValue="R$ 120,00"
        />
        <BookingSummary
          ticket
          rows={SAMPLE_ROWS}
          totalLabel="Total estimado"
          totalValue="R$ 120,00"
        />
        <View style={[styles.row, { gap: space[2] }]}>
          <BookingStatusBadge status={BookingStatus.PENDING_CONFIRMATION} />
          <BookingStatusBadge status={BookingStatus.CONFIRMED} />
        </View>
        <AgendaAppointmentCard
          service_name="Banho e tosa"
          provider_name="Marina"
          scheduled_at={new Date().toISOString()}
          customer_location="Av. Paulista, 1000"
          booking_status={BookingStatus.CONFIRMED}
          price={120}
          showChevron
          onPress={() => undefined}
        />
        <ServiceEditorCard
          name="Banho completo"
          durationLabel="90 min"
          prices={{ small: 'R$ 80', medium: 'R$ 100', large: 'R$ 130', cat: 'R$ 90' }}
          onEdit={() => undefined}
        />
      </View>
    </MGScreen>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  noWrap: {
    flexWrap: 'nowrap',
    alignItems: 'stretch',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
    columnGap: 8,
  },
  swatchCell: {
    width: '47%',
    minWidth: 140,
    flexGrow: 1,
  },
  radiusCell: {
    width: '30%',
    minWidth: 96,
    flexGrow: 1,
  },
  spaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  spaceName: {
    width: 72,
  },
  spaceValue: {
    width: 40,
  },
  frame: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  tall: {
    height: 320,
  },
})
