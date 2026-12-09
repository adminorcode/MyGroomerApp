import { ReactNode, useState } from 'react'
import { ActivityIndicator, Image, Linking, Platform, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { MGBadge, MGButton, MGCard, MGDivider, MGErrorState, MGIcon, MGIconButton, MGScreen, MGText, MGTextField } from '../../../design-system/components'
import type { MGIconName } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { isAlreadyDecided, useDecideVerification, useVerificationDetail } from '../../../hooks/useAdminVerifications'
import type { AdminVerificationsStackParamList } from '../../../navigation/types'
import { useWideNavigation } from '../../../navigation/wideNavigation'
import {
    AdminAttachment,
    AdminVerificationDetail,
    AdminVerificationItem,
    VERIFICATION_REASON_MAX,
    verificationAttachmentPath,
    verificationGalleryPath,
} from '../../../services/adminVerifications.service'
import { getErrorMessage } from '../../../utils/error'
import { formatDisplayPhone } from '../../../utils/formatPhone'
import { formatDocument } from '../../provider/documentMask'
import { formatBytes, formatSubmittedAt, photoCountLabel, STATUS_LABEL } from './verificationFormat'
import { useProtectedFile } from './useProtectedFile'

type Route = RouteProp<AdminVerificationsStackParamList, 'AdminVerificationDetail'>
type Navigation = StackNavigationProp<AdminVerificationsStackParamList, 'AdminVerificationDetail'>
type Panel = 'none' | 'approve' | 'return'
type Notice = { tone: 'success' | 'warning' | 'error'; text: string } | null

const CONCURRENT_NOTICE = 'Outra pessoa da equipe já decidiu este pedido. A fila foi atualizada e nenhuma nova decisão foi registrada.'

/**
 * Ticket 062: detalhe do pedido de validação (AC-05), documento só para admin com leitura no
 * rastro (AC-06), aprovar com confirmação (AC-07), devolver com motivo (AC-08) e aviso de
 * decisão concorrente (AC-09).
 */
export default function AdminVerificationDetailScreen() {
    const { space } = useMGTheme()
    const wide = useWideNavigation()
    const navigation = useNavigation<Navigation>()
    const { requestId } = useRoute<Route>().params
    const detail = useVerificationDetail(requestId)
    const backToQueue = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AdminVerifications'))

    return (
        <MGScreen
            scrollable
            loading={detail.isLoading}
            error={detail.isError ? getErrorMessage(detail.error) : null}
            onRetry={() => { void detail.refetch() }}
            contentStyle={{ paddingTop: wide ? space[6] : space[4], gap: space[5] }}
        >
            <View style={[styles.row, { gap: space[2] }]}>
                <MGIconButton
                    testID="verification-back"
                    accessibilityLabel="Voltar para a fila de cadastros"
                    icon={<MGIcon name="arrow-left" size={24} />}
                    onPress={backToQueue}
                />
                <MGText variant="label" color="secondary">Cadastros</MGText>
            </View>
            {detail.data ? <DetailBody data={detail.data} onBack={backToQueue} /> : null}
        </MGScreen>
    )
}

/**
 * 071: o mesmo detalhe dentro do painel ao lado da fila (computador). Duas colunas só quando o
 * painel tem largura para isso; "Abrir o próximo da fila" aparece depois da decisão.
 */
export function VerificationDetailPane({ requestId, onBack, onNext }: { requestId: string; onBack: () => void; onNext?: () => void }) {
    const { colors, space } = useMGTheme()
    const detail = useVerificationDetail(requestId)
    // Painel = janela − menu (240) − margens (48) − fila (400) − espaço (20) − respiro (40): ≈ 690 px em 1440.
    const twoColumns = useWindowDimensions().width >= 1360
    if (detail.isLoading) {
        return (
            <View accessibilityLabel="Carregando" style={[styles.row, { justifyContent: 'center', paddingVertical: space[8] }]}>
                <ActivityIndicator size="large" color={colors.action.primary} />
            </View>
        )
    }
    if (detail.isError || !detail.data) {
        return <MGCard><MGErrorState message={getErrorMessage(detail.error)} onRetry={() => { void detail.refetch() }} /></MGCard>
    }
    return (
        <View style={{ gap: space[5] }}>
            <DetailBody data={detail.data} onBack={onBack} onNext={onNext} twoColumns={twoColumns} />
        </View>
    )
}

function DetailBody({ data, onBack, onNext, twoColumns }: { data: AdminVerificationDetail; onBack: () => void; onNext?: () => void; twoColumns?: boolean }) {
    const { space } = useMGTheme()
    const windowWide = useWideNavigation()
    const wide = twoColumns ?? windowWide
    const { request, registration } = data
    const status = STATUS_LABEL[request.status]

    const facts: [string, string][] = [
        ['E-mail', registration.email],
        ['Telefone', formatDisplayPhone(registration.phone_number)],
        ['CPF / CNPJ', registration.document ? formatDocument(registration.document) : 'Não informado'],
        ['Tipo de profissional', registration.professional_types.join(' · ') || 'Não informado'],
        ['Enviado em', formatSubmittedAt(request.submitted_at)],
    ]

    const main = (
        <View style={{ gap: space[4] }}>
            <Section title="Dados do cadastro" icon="user" testID="verification-registration">
                <View style={{ gap: space[3] }}>
                    {facts.map(([label, value]) => <Fact key={label} label={label} value={value} />)}
                    <Fact label="Experiência" value={registration.experience || 'Não informada'} />
                    <Fact label="Certificações ou formação" value={registration.certifications || 'Não informadas (opcional)'} />
                </View>
            </Section>
            <IdentitySection requestId={request.id} document={data.identity_document} evidence={data.evidence} />
            <GallerySection requestId={request.id} gallery={data.gallery} />
        </View>
    )
    const side = (
        <View style={{ gap: space[4] }}>
            <Decision request={request} onBack={onBack} onNext={onNext} />
            <HistorySection history={data.history} currentId={request.id} />
        </View>
    )

    return (
        <>
            <View testID="verification-detail" style={{ gap: space[2] }}>
                <MGText variant="heading" accessibilityRole="header">{registration.name || request.provider_name}</MGText>
                <View style={[styles.row, styles.wrap, { gap: space[2] }]}>
                    <MGBadge tone={status.tone} label={status.label} />
                    <MGText variant="bodySmall" color="secondary">{photoCountLabel(data.gallery_photo_count)}</MGText>
                </View>
            </View>
            {wide ? (
                <View style={[styles.columns, { gap: space[5] }]}>
                    <View style={styles.mainColumn}>{main}</View>
                    <View style={styles.sideColumn}>{side}</View>
                </View>
            ) : (
                // Celular: o admin confere dados, documento e fotos antes de chegar à decisão.
                <View style={{ gap: space[4] }}>
                    {main}
                    <Decision request={request} onBack={onBack} onNext={onNext} />
                    <HistorySection history={data.history} currentId={request.id} />
                </View>
            )}
        </>
    )
}

function Section({ title, icon, children, testID, aside }: { title: string; icon: MGIconName; children: ReactNode; testID?: string; aside?: ReactNode }) {
    const { colors, space } = useMGTheme()
    return (
        <MGCard testID={testID}>
            <View style={{ gap: space[3] }}>
                <View style={[styles.row, { gap: space[2] }]}>
                    <MGIcon name={icon} size={20} color={colors.text.primary} />
                    <MGText variant="title" accessibilityRole="header" style={styles.flex}>{title}</MGText>
                    {aside}
                </View>
                {children}
            </View>
        </MGCard>
    )
}

function Fact({ label, value }: { label: string; value: string }) {
    const { space } = useMGTheme()
    return (
        <View style={{ gap: space[0.5] }}>
            <MGText variant="caption" color="secondary">{label}</MGText>
            <MGText variant="body">{value}</MGText>
        </View>
    )
}

function NoticeBox({ notice, testID }: { notice: NonNullable<Notice>; testID?: string }) {
    const { colors, space, radius } = useMGTheme()
    const palette = {
        success: { background: colors.feedback.successSurface, color: colors.feedback.success, icon: 'check' as MGIconName },
        warning: { background: colors.feedback.warningSurface, color: colors.feedback.warning, icon: 'circle-alert' as MGIconName },
        error: { background: colors.feedback.errorSurface, color: colors.feedback.error, icon: 'circle-alert' as MGIconName },
    }[notice.tone]
    return (
        <View testID={testID} accessibilityRole={notice.tone === 'success' ? undefined : 'alert'} accessibilityLiveRegion="polite" style={[styles.row, { alignItems: 'flex-start', gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: palette.background }]}>
            <MGIcon name={palette.icon} size={18} color={palette.color} />
            <MGText variant="bodySmall" color="primary" style={styles.flex}>{notice.text}</MGText>
        </View>
    )
}

/** AC-07, AC-08 e AC-09: aprovar com confirmação, devolver com motivo e aviso de decisão concorrente. */
function Decision({ request, onBack, onNext }: { request: AdminVerificationItem; onBack: () => void; onNext?: () => void }) {
    const { colors, space } = useMGTheme()
    const decide = useDecideVerification(request.id)
    const [panel, setPanel] = useState<Panel>('none')
    const [reason, setReason] = useState('')
    const [reasonTouched, setReasonTouched] = useState(false)
    const [notice, setNotice] = useState<Notice>(null)
    const reasonError = reasonTouched && !reason.trim() ? 'Informe o motivo da devolução.' : undefined
    const pending = request.status === 'pending'

    const run = async (input: { decision: 'approve' } | { decision: 'return'; reason: string }) => {
        setNotice(null)
        try {
            await decide.mutateAsync(input)
            setPanel('none')
            setNotice({
                tone: 'success',
                text: input.decision === 'approve'
                    ? 'Cadastro aprovado. O profissional recebeu o selo Verificado e o pedido saiu da fila.'
                    : 'Cadastro devolvido. O profissional pode editar e reenviar, e o pedido saiu da fila.',
            })
        } catch (error) {
            setPanel('none')
            setNotice(isAlreadyDecided(error) ? { tone: 'warning', text: CONCURRENT_NOTICE } : { tone: 'error', text: getErrorMessage(error) })
        }
    }

    const submitReturn = () => {
        setReasonTouched(true)
        if (!reason.trim() || decide.isPending) return
        void run({ decision: 'return', reason: reason.trim() })
    }

    return (
        <MGCard testID="verification-decision">
            <View style={{ gap: space[3] }}>
                <MGText variant="title" accessibilityRole="header">Decisão</MGText>
                {notice ? <NoticeBox notice={notice} testID={`verification-notice-${notice.tone}`} /> : null}
                {!pending ? (
                    <>
                        <MGText variant="bodySmall" color="secondary">
                            {request.status === 'approved'
                                ? `Aprovado${request.decided_by_name ? ` por ${request.decided_by_name}` : ''} em ${formatSubmittedAt(request.decided_at)}.`
                                : `Devolvido${request.decided_by_name ? ` por ${request.decided_by_name}` : ''} em ${formatSubmittedAt(request.decided_at)}.`}
                        </MGText>
                        {request.reason ? <Fact label="Motivo" value={request.reason} /> : null}
                        {onNext ? <MGButton testID="verification-next" label="Abrir o próximo da fila" iconRight={<MGIcon name="arrow-right" size={20} color={colors.text.inverse} />} onPress={onNext} /> : null}
                        <MGButton testID="verification-back-to-queue" label="Voltar para a fila" variant="secondary" onPress={onBack} />
                    </>
                ) : panel === 'approve' ? (
                    <View testID="verification-approve-confirm" style={{ gap: space[3] }}>
                        <MGText variant="body">{`Aprovar o cadastro de ${request.provider_name}? O profissional recebe o selo Verificado e o pedido sai da fila.`}</MGText>
                        <MGButton label="Confirmar aprovação" loading={decide.isPending} disabled={decide.isPending} onPress={() => { void run({ decision: 'approve' }) }} />
                        <MGButton label="Cancelar" variant="tertiary" disabled={decide.isPending} onPress={() => setPanel('none')} />
                    </View>
                ) : panel === 'return' ? (
                    <View testID="verification-return-form" style={{ gap: space[2] }}>
                        <MGTextField
                            required
                            label="Motivo da devolução"
                            placeholder="Explique o que o profissional precisa ajustar."
                            helperText="O profissional recebe este motivo por e-mail."
                            value={reason}
                            maxLength={VERIFICATION_REASON_MAX}
                            multiline
                            textAlignVertical="top"
                            style={{ minHeight: 108, paddingVertical: space[3] }}
                            editable={!decide.isPending}
                            onChangeText={setReason}
                            onBlur={() => setReasonTouched(true)}
                            error={reasonError}
                            compact
                        />
                        <MGText variant="caption" color="secondary" style={styles.counter}>{`${reason.length}/${VERIFICATION_REASON_MAX}`}</MGText>
                        <MGButton label="Devolver cadastro" variant="destructive" loading={decide.isPending} disabled={decide.isPending} onPress={submitReturn} />
                        <MGButton label="Cancelar" variant="tertiary" disabled={decide.isPending} onPress={() => { setPanel('none'); setReasonTouched(false) }} />
                    </View>
                ) : (
                    <>
                        <MGText variant="bodySmall" color="secondary">Confira o documento e as fotos antes de decidir. Aprovar concede o selo Verificado.</MGText>
                        <MGButton label="Aprovar cadastro" iconLeft={<MGIcon name="badge-check" size={20} color={colors.text.inverse} />} onPress={() => { setNotice(null); setPanel('approve') }} />
                        <MGButton label="Devolver com motivo" variant="secondary" onPress={() => { setNotice(null); setPanel('return') }} />
                    </>
                )}
            </View>
        </MGCard>
    )
}

/** AC-06 (D04): documento e evidências só abrem por toque; cada abertura grava uma leitura no rastro. */
function IdentitySection({ requestId, document, evidence }: { requestId: string; document: AdminAttachment | null; evidence: AdminAttachment[] }) {
    const { space } = useMGTheme()
    const [open, setOpen] = useState<{ file: AdminAttachment; attempt: number } | null>(null)
    const toggle = (file: AdminAttachment) => setOpen(current => (current?.file.id === file.id ? null : { file, attempt: (current?.attempt ?? 0) + 1 }))

    return (
        <Section title="Documento de identidade" icon="id-card" testID="verification-identity">
            <MGText variant="caption" color="secondary">Dado pessoal. Cada abertura fica registrada no rastro da equipe.</MGText>
            {document ? (
                <AttachmentRow file={document} label="Foto do RG ou da CNH" opened={open?.file.id === document.id} onToggle={() => toggle(document)} testID="verification-open-document" />
            ) : (
                <NoticeBox notice={{ tone: 'warning', text: 'O profissional não enviou a foto do RG ou da CNH.' }} testID="verification-identity-missing" />
            )}
            {open?.file.id === document?.id && open ? <AttachmentViewer requestId={requestId} file={open.file} attempt={open.attempt} /> : null}
            {evidence.length ? (
                <View style={{ gap: space[2] }}>
                    <MGDivider />
                    <MGText variant="label">{`Evidências (${evidence.length})`}</MGText>
                    {evidence.map(file => (
                        <View key={file.id} style={{ gap: space[2] }}>
                            <AttachmentRow file={file} label={file.name} opened={open?.file.id === file.id} onToggle={() => toggle(file)} testID={`verification-open-evidence-${file.id}`} />
                            {open?.file.id === file.id ? <AttachmentViewer requestId={requestId} file={file} attempt={open.attempt} /> : null}
                        </View>
                    ))}
                </View>
            ) : null}
        </Section>
    )
}

function AttachmentRow({ file, label, opened, onToggle, testID }: { file: AdminAttachment; label: string; opened: boolean; onToggle: () => void; testID: string }) {
    const { colors, space } = useMGTheme()
    return (
        <View style={[styles.row, styles.wrap, { gap: space[3] }]}>
            <MGIcon name={file.mime_type === 'application/pdf' ? 'file-text' : 'image'} size={20} color={colors.text.secondary} />
            <View style={[styles.flex, { minWidth: 160 }]}>
                <MGText variant="bodySmall">{label}</MGText>
                <MGText variant="caption" color="secondary">{`${file.name} · ${formatBytes(file.size)}`}</MGText>
            </View>
            <MGButton
                testID={testID}
                label={opened ? 'Fechar' : file.kind === 'identity_document' ? 'Ver documento' : 'Abrir'}
                accessibilityLabel={opened ? `Fechar ${label}` : file.kind === 'identity_document' ? 'Ver documento' : `Abrir ${label}`}
                variant="secondary"
                size="sm"
                fullWidth={false}
                onPress={onToggle}
            />
        </View>
    )
}

function AttachmentViewer({ requestId, file, attempt }: { requestId: string; file: AdminAttachment; attempt: number }) {
    const { colors, space, radius } = useMGTheme()
    const loaded = useProtectedFile(verificationAttachmentPath(requestId, file.id), file.mime_type, attempt)
    const pdf = file.mime_type === 'application/pdf'
    return (
        <View testID="verification-document-viewer" style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border.subtle, backgroundColor: colors.surface.canvas, padding: space[3], gap: space[2] }}>
            {loaded.loading ? (
                <View accessibilityLabel="Carregando o arquivo" style={[styles.center, { minHeight: 160 }]}><ActivityIndicator color={colors.action.primary} /></View>
            ) : loaded.error ? (
                <NoticeBox notice={{ tone: 'error', text: `Não foi possível abrir o arquivo. ${loaded.error}` }} />
            ) : loaded.uri && pdf ? (
                <MGButton label="Abrir PDF em nova aba" variant="secondary" onPress={() => { void Linking.openURL(loaded.uri!).catch(() => {}) }} />
            ) : loaded.uri ? (
                <Image
                    testID="verification-document-image"
                    accessibilityLabel={file.kind === 'identity_document' ? 'Foto do documento de identidade' : `Imagem ${file.name}`}
                    source={{ uri: loaded.uri }}
                    resizeMode="contain"
                    style={{ width: '100%', height: 320, borderRadius: radius.sm }}
                />
            ) : null}
            {Platform.OS !== 'web' && pdf ? <MGText variant="caption" color="secondary">O PDF abre no visualizador do aparelho.</MGText> : null}
        </View>
    )
}

/** AC-05 e D12: fotos da galeria; a quantidade não bloqueia. */
function GallerySection({ requestId, gallery }: { requestId: string; gallery: { id: string }[] }) {
    const { space } = useMGTheme()
    return (
        <Section title={`Fotos de trabalhos (${gallery.length})`} icon="image" testID="verification-gallery">
            {gallery.length === 0 ? (
                <MGText variant="bodySmall" color="secondary">Nenhuma foto na galeria do perfil público. A quantidade de fotos não impede a validação.</MGText>
            ) : (
                <View role="list" aria-label="Fotos de trabalhos" style={[styles.row, styles.wrap, { gap: space[2] }]}>
                    {gallery.map((photo, index) => <GalleryPhoto key={photo.id} requestId={requestId} photoId={photo.id} index={index} />)}
                </View>
            )}
        </Section>
    )
}

function GalleryPhoto({ requestId, photoId, index }: { requestId: string; photoId: string; index: number }) {
    const { colors, radius } = useMGTheme()
    const loaded = useProtectedFile(verificationGalleryPath(requestId, photoId))
    return (
        <View role="listitem" style={[styles.center, styles.thumb, { borderRadius: radius.md, backgroundColor: colors.surface.canvas, borderColor: colors.border.subtle }]}>
            {loaded.uri ? (
                <Image testID="verification-gallery-photo" accessibilityLabel={`Foto de trabalho ${index + 1}`} source={{ uri: loaded.uri }} resizeMode="cover" style={[styles.thumbImage, { borderRadius: radius.md }]} />
            ) : loaded.error ? (
                <MGIcon name="image" size={24} color={colors.text.secondary} />
            ) : (
                <ActivityIndicator color={colors.action.primary} />
            )}
        </View>
    )
}

function HistorySection({ history, currentId }: { history: AdminVerificationItem[]; currentId: string }) {
    const { space } = useMGTheme()
    return (
        <Section title="Histórico" icon="clock" testID="verification-history">
            <View role="list" aria-label="Pedidos e decisões" style={{ gap: space[3] }}>
                {history.map((item, index) => {
                    const status = STATUS_LABEL[item.status]
                    return (
                        <View key={item.id} role="listitem" style={{ gap: space[1] }}>
                            {index ? <MGDivider /> : null}
                            <View style={[styles.row, styles.wrap, { gap: space[2], paddingTop: index ? space[2] : 0 }]}>
                                <MGBadge tone={status.tone} label={status.label} />
                                {item.id === currentId ? <MGText variant="caption" color="secondary">Este pedido</MGText> : null}
                            </View>
                            <MGText variant="bodySmall">{`Enviado em ${formatSubmittedAt(item.submitted_at)}`}</MGText>
                            {item.decided_at ? (
                                <MGText variant="bodySmall" color="secondary">
                                    {`${item.status === 'approved' ? 'Aprovado' : 'Devolvido'} em ${formatSubmittedAt(item.decided_at)}${item.decided_by_name ? ` por ${item.decided_by_name}` : ''}`}
                                </MGText>
                            ) : null}
                            {item.reason ? <MGText variant="bodySmall" color="secondary">{`Motivo: ${item.reason}`}</MGText> : null}
                        </View>
                    )
                })}
            </View>
        </Section>
    )
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    wrap: { flexWrap: 'wrap' },
    flex: { flex: 1, minWidth: 0 },
    center: { alignItems: 'center', justifyContent: 'center' },
    columns: { flexDirection: 'row', alignItems: 'flex-start' },
    mainColumn: { flex: 3, minWidth: 0 },
    sideColumn: { flex: 2, minWidth: 0 },
    counter: { alignSelf: 'flex-end' },
    thumb: { width: 104, height: 104, borderWidth: 1, overflow: 'hidden' },
    thumbImage: { width: '100%', height: '100%' },
})
