import { Pressable, StyleSheet, View } from 'react-native'
import { RequestGroup } from '../../types/request.types'
import { formatMoney } from '../../utils/formatMoney'
import { TOTAL_TO_AGREE, TravelFeeQuote, totalLabel, travelFeeShortLabel } from '../../utils/travelFee'
import MGAvatar from '../components/MGAvatar'
import MGBadge, { MGBadgeTone } from '../components/MGBadge'
import MGButton from '../components/MGButton'
import MGCard from '../components/MGCard'
import MGDivider from '../components/MGDivider'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import ScheduleConflictNotice from './ScheduleConflictNotice'
import { useMGTheme } from '../theme/useMGTheme'
import { radius } from '../tokens/radius'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import type { AreaNotice } from '../../utils/serviceArea'
import { formatWeightLabel } from '../../utils/weight'

type IconName = Parameters<typeof MGIcon>[0]['name']

// Status com texto e ícone (R6). Pendente em info, como no canvas v1.1.
const STATUS: Record<RequestGroup, { label: string, tone: MGBadgeTone, icon: IconName }> = {
  pending: { label: 'Pendente', tone: 'info', icon: 'clock-3' },
  accepted: { label: 'Aceita', tone: 'confirmed', icon: 'check' },
  rejected: { label: 'Recusada', tone: 'neutral', icon: 'ban' },
}

export type RequestCardProps = {
  petName?: string | null
  petPhotoUrl?: string | null
  petPhotoPath?: string | null
  petWeightKg?: number | null
  customerName?: string | null
  serviceName?: string | null
  scheduledAtLabel: string
  location?: string | null
  price?: number | null
  /**
   * Plano 059: taxa de deslocamento gravada no pedido. Com ela, o rodapé mostra o total estimado
   * (serviço + deslocamento) e uma linha curta do deslocamento. Sem ela (pedido antigo), só o valor.
   */
  travelFee?: TravelFeeQuote | null
  /** Serviço + deslocamento gravados; null quando o por km ficou a combinar. */
  totalPrice?: number | null
  /** Plano 040: produtos que o tutor prefere que sejam usados. */
  tutorProducts?: string | null
  /** Plano 036: frases de possível conflito na agenda, enquanto houver chance de conflito. */
  conflictLines?: string[]
  /** Plano 038: endereço fora da área ou bairro não identificado. Informa, não bloqueia a resposta. */
  areaNotice?: AreaNotice | null
  group: RequestGroup
  /** Qual resposta está em envio. Os dois botões ficam bloqueados enquanto houver uma. */
  responding?: 'accept' | 'reject' | null
  /** Outra solicitação está sendo respondida: bloqueia os botões desta. */
  blocked?: boolean
  onAccept?: () => void
  onReject?: () => void
  onOpen?: () => void
}

export default function RequestCard({
  petName,
  petPhotoUrl,
  petPhotoPath,
  petWeightKg,
  customerName,
  serviceName,
  scheduledAtLabel,
  location,
  price,
  travelFee = null,
  totalPrice,
  tutorProducts,
  conflictLines = [],
  areaNotice = null,
  group,
  responding = null,
  blocked = false,
  onAccept,
  onReject,
  onOpen,
}: RequestCardProps) {
  const { colors, space, fonts } = useMGTheme()
  const storedPhoto = useAuthorizedImage(petPhotoPath)
  const photoUri = storedPhoto ?? petPhotoUrl
  const pet = petName?.trim() || 'Pet não informado'
  const tutor = customerName?.trim() || 'Tutor não informado'
  const service = serviceName?.trim() || 'Serviço'
  const address = location?.trim() || 'Endereço não informado'
  const status = STATUS[group]
  const canRespond = group === 'pending' && Boolean(onAccept && onReject)
  const statusIconColor = status.tone === 'confirmed' ? colors.feedback.success : status.tone === 'info' ? colors.feedback.info : colors.text.primary

  const summary = (
        <View style={[styles.top, { gap: space[4] }]}>
          {photoUri ? (
            <MGAvatar uri={photoUri} name={pet} kind="pet" size={56} />
          ) : (
            <View accessibilityLabel={pet} style={[styles.petFallback, { backgroundColor: colors.surface.band }]}>
              <MGIcon name="paw-print" size={24} color={colors.action.primary} />
            </View>
          )}
          <View style={[styles.details, { gap: space[0.5] }]}>
            <View style={[styles.titleRow, { gap: space[2] }]}>
              {/* v1.1 (057): "Pet · Serviço" em Nunito 800; quebra linha em vez de reticências. */}
              <MGText style={{ flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.text.primary }}>{pet} · {service}</MGText>
              <MGBadge label={status.label} tone={status.tone} icon={<MGIcon name={status.icon} size={12} strokeWidth={2.5} color={statusIconColor} />} />
            </View>
            <MGText variant="bodySmall" color="secondary" numberOfLines={1}>Tutor: {tutor}</MGText>
            <MGText variant="bodySmall" color="secondary" numberOfLines={1}>Peso: {formatWeightLabel(petWeightKg)}</MGText>
            <View style={[styles.line, { gap: space[2] }]}>
              <MGIcon name="calendar-days" size={16} color={colors.text.secondary} />
              <MGText variant="bodySmall" style={styles.lineText}>{scheduledAtLabel}</MGText>
            </View>
            <View style={[styles.line, { gap: space[2] }]}>
              <MGIcon name="map-pin" size={16} color={colors.text.secondary} />
              <MGText variant="bodySmall" color="secondary" style={styles.lineText}>{address}</MGText>
            </View>
            {tutorProducts?.trim() ? (
              <View testID="request-card-tutor-products" style={[styles.line, { gap: space[2] }]}>
                <MGIcon name="package" size={16} color={colors.text.secondary} />
                <MGText variant="bodySmall" numberOfLines={2} style={styles.lineText}>Produtos do tutor: {tutorProducts.trim()}</MGText>
              </View>
            ) : null}
          </View>
        </View>
  )

  const card = (
      <MGCard padding={space[4]}>
        {onOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Abrir ficha de ${pet}, ${scheduledAtLabel}`}
            onPress={onOpen}
          >
            {summary}
          </Pressable>
        ) : summary}
        {group !== 'rejected' && areaNotice ? (
          <View style={{ marginTop: space[3] }}>
            <ScheduleConflictNotice testID="request-card-area" title={areaNotice.title} lines={[areaNotice.line]} />
          </View>
        ) : null}
        {group !== 'rejected' && conflictLines.length ? (
          <View style={{ marginTop: space[3] }}>
            <ScheduleConflictNotice testID="request-card-conflict" lines={conflictLines} />
          </View>
        ) : null}
        <MGDivider space={space[3]} />
        <View style={[styles.footer, { gap: space[3] }]}>
          {travelFee && price != null ? (
            <View
              style={styles.price}
              testID="request-card-total"
              accessible
              accessibilityLabel={`Total estimado: ${totalLabel(totalPrice)}. Serviço ${formatMoney(price)} · ${travelFeeShortLabel(travelFee)}`}
            >
              <MGText variant="caption" color="secondary">Total estimado</MGText>
              {totalPrice == null ? (
                <MGText variant="body" color="support" style={{ fontFamily: fonts.semibold }}>{TOTAL_TO_AGREE}</MGText>
              ) : (
                <MGText style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 28, color: colors.support.default, fontVariant: ['tabular-nums'] }}>{formatMoney(totalPrice)}</MGText>
              )}
              <MGText variant="caption" color="secondary" testID="request-card-travel">
                {`Serviço ${formatMoney(price)} · ${travelFeeShortLabel(travelFee)}`}
              </MGText>
            </View>
          ) : (
            <View style={styles.price}>
              <MGText variant="caption" color="secondary">Valor estimado</MGText>
              {price == null ? (
                <MGText variant="title">Valor não informado</MGText>
              ) : (
                <MGText style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 28, color: colors.support.default, fontVariant: ['tabular-nums'] }}>{formatMoney(price)}</MGText>
              )}
            </View>
          )}
          {canRespond ? (
            <View style={[styles.actions, { gap: space[2] }]}>
              <MGButton
                label="Recusar"
                accessibilityLabel={`Recusar solicitação de ${pet}, ${scheduledAtLabel}`}
                variant="secondary"
                size="sm"
                fullWidth={false}
                style={styles.button}
                loading={responding === 'reject'}
                disabled={responding !== null || blocked}
                onPress={onReject}
              />
              <MGButton
                label="Aceitar"
                accessibilityLabel={`Aceitar solicitação de ${pet}, ${scheduledAtLabel}`}
                size="sm"
                fullWidth={false}
                style={styles.button}
                loading={responding === 'accept'}
                disabled={responding !== null || blocked}
                onPress={onAccept}
              />
            </View>
          ) : null}
        </View>
      </MGCard>
  )

  return (
    <View role="article" aria-label={`Solicitação de ${pet}, ${scheduledAtLabel}`} style={{ marginBottom: space[3] }}>
      {card}
    </View>
  )
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  details: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  line: { flexDirection: 'row', alignItems: 'flex-start' },
  lineText: { flex: 1 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  price: { flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  // Largura fixa: o botão não encolhe para o spinner enquanto a resposta é enviada.
  button: { minWidth: 88 },
  petFallback: { width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
})
