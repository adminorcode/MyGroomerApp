import { ReactNode, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Award, FileUp, IdCard, Mail, PawPrint, Phone, ShieldCheck, Trash2, UserRound } from 'lucide-react-native'
import * as DocumentPicker from 'expo-document-picker'
import { MGButton, MGIconButton, MGScreen, MGText, MGTextField, showToast } from '../../design-system/components'
import { revealView } from '../../utils/revealView'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { clearRegistrationDraft, loadRegistrationDraft, saveRegistrationDraft } from '../../services/professionalRegistrationDraft'
import { getProfessionalRegistration, getPublicProfessionalTypes, saveProfessionalRegistration } from '../../services/professionalRegistration.service'
import { getErrorMessage } from '../../utils/error'
import { emptyRegistration, evidenceOf, FILE_TYPES, IDENTITY_FILE_TYPES, identityDocumentOf, isIdentityDocument, MAX_FILES, MAX_FILE_SIZE, ProfessionalRegistration, registrationErrors, registrationPayload, RegistrationAttachment } from './professionalRegistrationModel'
import { useAuthStore } from '../../store/authStore'
import ProfessionalDocumentField from './ProfessionalDocumentField'
import MGArtwork from '../../design-system/components/MGArtwork'
import { OptionCard, StepFooter, StepProgress } from '../../design-system/patterns'
import AuthTaskLayout from '../../components/auth/AuthTaskLayout'
import PasswordField from '../../components/auth/PasswordField'
import PhoneField from '../../components/auth/PhoneField'
import { APP_NAME } from '../../constants/brand'

type Props = {
  authenticated?: boolean
  /** CMP-05 / Q1: tela 26 (retomada autenticada) mostra a faixa teal com o título; a tela 04 segue sem faixa (R4). */
  tealHeader?: boolean
  registeredEmail?: string
  onRestoreRegisteredAccount?: (email: string) => void
  onExit: () => void
  onBack?: () => void
  onContinue: (value: ProfessionalRegistration, password: string) => Promise<void>
  onLogin?: () => void
}

function FieldRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  const { space } = useMGTheme()
  return <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start' }}><View style={{ paddingTop: space[1] }}>{icon}</View><View style={{ flex: 1, minWidth: 0 }}>{children}</View></View>
}

/** Tamanho legível: arquivos pequenos em KB (antes apareciam como "0 MB"). */
function fileSizeLabel(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024)).toLocaleString('pt-BR')} KB`
  return `${(size / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} MB`
}

async function attachmentFromAsset(asset: DocumentPicker.DocumentPickerAsset): Promise<RegistrationAttachment> {
  const size = asset.size ?? asset.file?.size ?? 0
  const extension = asset.name.split('.').pop()?.toLowerCase()
  const mimeFromExtension = extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : extension === 'png' ? 'image/png' : extension === 'pdf' ? 'application/pdf' : ''
  const mime = asset.mimeType || mimeFromExtension
  if (!mimeFromExtension || !FILE_TYPES.includes(mime) || mime !== mimeFromExtension) throw new Error(`${asset.name}: selecione um arquivo JPG, PNG ou PDF.`)
  if (size <= 0) throw new Error(`${asset.name}: o arquivo está vazio ou não pôde ser lido.`)
  if (size > MAX_FILE_SIZE) throw new Error(`${asset.name}: o tamanho máximo é 10 MB por arquivo.`)
  let base64: string
  if (Platform.OS === 'web' && asset.file) {
    base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo. Selecione-o novamente.'))
      reader.readAsDataURL(asset.file!)
    })
  } else {
    const { File } = await import('expo-file-system')
    base64 = await new File(asset.uri).base64()
  }
  return { name: asset.name, mime_type: mime, size, base64 }
}

// Ordem visual do formulário.
const ERROR_ORDER = ['name', 'document', 'phone_number', 'email', 'experience', 'professional_type_ids', 'password'] as const

export default function ProfessionalRegistrationForm({ authenticated = false, tealHeader = false, registeredEmail, onRestoreRegisteredAccount, onExit, onBack = onExit, onContinue, onLogin }: Props) {
  const { colors, space, radius, elevation } = useMGTheme()
  const { width, fontScale } = useWindowDimensions()
  const compact = width < 600
  const stackedActions = width < 360 || fontScale > 1.3
  const queryClient = useQueryClient()
  const userId = useAuthStore(state => state.user?.id)
  const [value, setValue] = useState<ProfessionalRegistration>({ ...emptyRegistration })
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState<Set<string>>(new Set())
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState<'draft' | 'continue' | null>(null)
  const [readingFiles, setReadingFiles] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [identityError, setIdentityError] = useState<string | null>(null)
  const [readingIdentity, setReadingIdentity] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [initializing, setInitializing] = useState(!authenticated)
  const [restored, setRestored] = useState(false)
  const loadedAccount = useRef<string | null>(null)
  // Primeiro erro ao continuar: campo de texto recebe foco; os tipos de atuação rolam até o grupo e avisam.
  const inputs = useRef<Partial<Record<'name' | 'document' | 'phone_number' | 'email' | 'experience' | 'password', TextInput | null>>>({})
  const typesRef = useRef<View>(null)
  const authScrollRef = useRef<KeyboardAwareScrollView>(null)
  const screenScrollRef = useRef<ScrollView>(null)
  const types = useQuery({ queryKey: ['professional-types-public'], queryFn: getPublicProfessionalTypes, retry: false })
  const registration = useQuery({ queryKey: ['professional-registration', userId], queryFn: getProfessionalRegistration, enabled: authenticated, retry: false, refetchOnWindowFocus: false })

  useEffect(() => {
    if (authenticated) return
    let active = true
    void loadRegistrationDraft().then(draft => {
      if (active && draft) {
        const { registered_email, ...data } = draft
        setValue(data)
        setRestored(true)
        if (registered_email) onRestoreRegisteredAccount?.(registered_email)
      }
    }).catch(() => {
      if (active) setDraftError('Não foi possível recuperar o rascunho. Tente abrir o cadastro novamente.')
    }).finally(() => { if (active) setInitializing(false) })
    return () => { active = false }
  }, [authenticated, onRestoreRegisteredAccount])

  useEffect(() => {
    if (!registration.data || loadedAccount.current === userId) return
    const { status: _status, ...data } = registration.data
    setValue(data)
    loadedAccount.current = userId ?? null
    setRestored(registration.data.status === 'draft')
  }, [registration.data, userId])

  useEffect(() => {
    if (registeredEmail) setValue(previous => ({ ...previous, email: registeredEmail }))
  }, [registeredEmail])

  const errors = registrationErrors(value, authenticated ? undefined : password)
  const activeTypes = new Set((types.data ?? []).map(type => type.id))
  const inactiveSelection = !!types.data && value.professional_type_ids.some(id => !activeTypes.has(id))
  const availableSelection = value.professional_type_ids.filter(id => activeTypes.has(id))
  const unavailable = types.isLoading || types.isError || !availableSelection.length || !!busy || readingFiles || initializing || (authenticated && (!registration.data || registration.isError))
  const fieldError = (field: keyof typeof errors) => attempted || touched.has(field) ? errors[field] : undefined
  const touch = (field: string) => setTouched(previous => new Set([...previous, field]))
  const update = <K extends keyof ProfessionalRegistration>(field: K, next: ProfessionalRegistration[K]) => setValue(previous => ({ ...previous, [field]: next }))
  const iconProps = { size: space[6], color: colors.text.primary, strokeWidth: 1.8 }

  const revealFirstError = (found: ReturnType<typeof registrationErrors>) => {
    const first = ERROR_ORDER.find(key => found[key])
    if (!first) return
    if (first === 'professional_type_ids') {
      revealView(typesRef.current, authScrollRef.current ?? screenScrollRef.current)
      showToast(found[first]!)
      return
    }
    inputs.current[first]?.focus()
  }

  const save = async (mode: 'draft' | 'continue') => {
    if (busy || readingFiles || readingIdentity || initializing) return
    setError(null)
    // A temporary catalog failure must not erase the selection from a saved draft.
    const payload = registrationPayload({ ...value, professional_type_ids: types.data ? availableSelection : value.professional_type_ids })
    if (mode === 'continue') {
      setAttempted(true)
      const found = registrationErrors(payload, authenticated ? undefined : password)
      if (Object.keys(found).length) revealFirstError(found)
      if (Object.keys(found).length || types.isError || types.isLoading) return
    }
    setBusy(mode)
    try {
      if (mode === 'draft') {
        if (authenticated) {
          const saved = await saveProfessionalRegistration(payload, 'draft')
          queryClient.setQueryData(['professional-registration', userId], saved)
        } else {
          // Explicit fields only: a password can never enter the persisted draft.
          await saveRegistrationDraft({ ...payload, ...(registeredEmail ? { registered_email: registeredEmail } : {}) })
        }
        onExit()
      } else {
        await onContinue(payload, password)
        if (!authenticated) await clearRegistrationDraft().catch(() => {})
      }
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally { setBusy(null) }
  }

  const selectFiles = async () => {
    setFileError(null)
    try {
      // Invoke directly from the press for browser user-activation requirements.
      const result = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, multiple: true, copyToCacheDirectory: true, base64: false })
      if (result.canceled) return
      setReadingFiles(true)
      const accepted: RegistrationAttachment[] = []
      const failures: string[] = []
      for (const asset of result.assets) {
        try {
          if (evidenceOf(value).length + accepted.length >= MAX_FILES) throw new Error('Você pode anexar até 5 arquivos. Remova um para selecionar outro.')
          accepted.push(await attachmentFromAsset(asset))
        } catch (caught) { failures.push(getErrorMessage(caught)) }
        finally { if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri) }
      }
      if (accepted.length) setValue(previous => ({ ...previous, attachments: [...previous.attachments, ...accepted] }))
      if (failures.length) setFileError(failures.join('\n'))
    } catch (caught) { setFileError(getErrorMessage(caught)) }
    finally { setReadingFiles(false) }
  }

  // Ticket 062 (D11): foto do RG ou da CNH, uma só, JPG ou PNG. Trocar substitui a anterior.
  const selectIdentity = async () => {
    setIdentityError(null)
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: IDENTITY_FILE_TYPES, multiple: false, copyToCacheDirectory: true, base64: false })
      if (result.canceled || !result.assets?.[0]) return
      const asset = result.assets[0]
      setReadingIdentity(true)
      try {
        const file = await attachmentFromAsset(asset)
        if (!IDENTITY_FILE_TYPES.includes(file.mime_type)) throw new Error(`${asset.name}: a foto do documento deve ser JPG ou PNG.`)
        setValue(previous => ({ ...previous, attachments: [...previous.attachments.filter(item => !isIdentityDocument(item)), { ...file, kind: 'identity_document' }] }))
      } finally {
        if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
      }
    } catch (caught) { setIdentityError(getErrorMessage(caught)) }
    finally { setReadingIdentity(false) }
  }
  const identity = identityDocumentOf(value)
  const evidence = evidenceOf(value)
  const fileBusy = !!busy || readingFiles || readingIdentity

  const awaitingAccount = authenticated && (registration.isLoading || (!loadedAccount.current && !!registration.data))
  // Revisão UI (027): a orientação de tipo só vale quando o formulário está visível (não em carregamento nem erro).
  const formShown = !initializing && !awaitingAccount && !(authenticated && registration.isError)
  const draftBlocked = !!busy || readingFiles || initializing || awaitingAccount || (authenticated && registration.isError)
  const saveDraft = () => { if (!draftBlocked) void save('draft') }
  // Ícones da coluna esquerda só na retomada autenticada (tela 26); o passo 1 do canvas não os usa.
  const row = (icon: ReactNode, children: ReactNode) => authenticated ? <FieldRow icon={icon}>{children}</FieldRow> : children
  const counter = (length: number) => <MGText variant="caption" color="secondary" style={{ alignSelf: 'flex-end', marginTop: space[1], marginBottom: space[4] }}>{length}/500</MGText>

  const fields = (
    <>
      {row(<UserRound {...iconProps} />, <MGTextField ref={node => { inputs.current.name = node }} required label="Nome completo" placeholder="Digite seu nome completo" value={value.name} maxLength={150} autoComplete="name" autoCapitalize="words" editable={!busy} onChangeText={next => update('name', next)} onBlur={() => touch('name')} error={fieldError('name')} />)}
      {row(<IdCard {...iconProps} />, <ProfessionalDocumentField ref={node => { inputs.current.document = node }} value={value.document} editable={!busy} onChange={next => update('document', next)} onBlur={() => touch('document')} error={fieldError('document')} />)}
      {row(<Phone {...iconProps} />, <PhoneField ref={node => { inputs.current.phone_number = node }} required value={value.phone_number} editable={!busy} onChange={next => update('phone_number', next)} onBlur={() => touch('phone_number')} error={fieldError('phone_number')} />)}
      {row(<Mail {...iconProps} />, <MGTextField ref={node => { inputs.current.email = node }} required label="E-mail" placeholder="seuemail@exemplo.com" value={value.email} autoComplete="email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!authenticated && !registeredEmail && !busy} onChangeText={next => update('email', next)} onBlur={() => touch('email')} error={fieldError('email')} helperText={authenticated || registeredEmail ? 'E-mail de acesso da sua conta.' : undefined} />)}
      {row(<PawPrint {...iconProps} />, <View><MGTextField ref={node => { inputs.current.experience = node }} required label="Experiência" placeholder="Conte há quanto tempo trabalha na área, seus principais serviços e diferenciais." value={value.experience} maxLength={500} multiline textAlignVertical="top" style={{ minHeight: 108, paddingVertical: space[3] }} editable={!busy} onChangeText={next => update('experience', next)} onBlur={() => touch('experience')} error={fieldError('experience')} compact />{counter(value.experience.length)}</View>)}
      {row(<IdCard {...iconProps} />, (
        <View testID="identity-document-field" style={{ padding: space[4], gap: space[3], marginBottom: space[4], borderWidth: 1, borderColor: colors.border.control, borderRadius: radius.md, backgroundColor: colors.surface.default }}>
          <View style={{ gap: space[1] }}>
            <MGText variant="title">Foto do RG ou da CNH</MGText>
            <MGText variant="bodySmall">Obrigatória para enviar o cadastro à validação. Só a equipe do {APP_NAME} vê esta foto.</MGText>
            <MGText variant="caption" color="secondary">JPG ou PNG · até 10 MB · frente do documento, legível</MGText>
          </View>
          {identity ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <View style={{ flex: 1, minWidth: 0 }}><MGText variant="bodySmall" style={{ flexShrink: 1 }}>{identity.name}</MGText><MGText variant="caption" color="secondary">{fileSizeLabel(identity.size)}</MGText></View>
              <MGIconButton accessibilityLabel={`Remover a foto do documento ${identity.name}`} disabled={fileBusy} onPress={() => update('attachments', value.attachments.filter(item => !isIdentityDocument(item)))} icon={<Trash2 color={colors.feedback.error} size={space[5]} />} />
            </View>
          ) : null}
          <MGButton label={identity ? 'Trocar foto do documento' : 'Enviar foto do documento'} variant="secondary" disabled={fileBusy} loading={readingIdentity} onPress={() => { void selectIdentity() }} />
          {identityError ? <MGText accessibilityRole="alert" color="error" variant="bodySmall">{identityError}</MGText> : null}
        </View>
      ))}
      {row(<Award {...iconProps} />, <View><MGTextField label="Certificações ou formação" helperText="Opcional." placeholder="Liste seus cursos, formações ou certificações relevantes." value={value.certifications} maxLength={500} multiline textAlignVertical="top" style={{ minHeight: 108, paddingVertical: space[3] }} editable={!busy} onChangeText={next => update('certifications', next)} onBlur={() => touch('certifications')} error={fieldError('certifications')} compact />{counter(value.certifications.length)}</View>)}
      <View ref={typesRef} style={{ gap: space[2], marginBottom: space[4] }}>
        <MGText variant="label">Tipos de atuação *</MGText>
        {types.isLoading || types.isError ? null : !types.data?.length ? <MGText variant="bodySmall" color="secondary">Nenhum tipo de atuação disponível no momento. Tente novamente mais tarde.</MGText> : (
          // D-04: escolhido = fundo branco, borda 2 px `text.primary` e texto 800; nada de rosa claro.
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{types.data.map(type => {
            const selected = value.professional_type_ids.includes(type.id)
            return <OptionCard key={type.id} testID={`professional-type-${type.id}`} accessibilityRole="checkbox" label={type.name} icon={selected ? 'check' : undefined} selected={selected} disabled={!!busy} onPress={() => update('professional_type_ids', selected ? value.professional_type_ids.filter(id => id !== type.id) : [...value.professional_type_ids, type.id])} style={{ flexBasis: '40%' }} />
          })}</View>
        )}
        <MGText variant="caption" color="secondary">Selecione um ou mais tipos em que você atua.</MGText>
        {inactiveSelection ? <MGText variant="bodySmall" color="warning">Um tipo salvo ficou indisponível. Escolha entre os tipos ativos; os indisponíveis serão retirados ao salvar.</MGText> : null}
        {fieldError('professional_type_ids') ? <MGText variant="caption" color="error">{fieldError('professional_type_ids')}</MGText> : null}
      </View>
      <View style={{ padding: space[4], gap: space[3], borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border.control, borderRadius: radius.md, backgroundColor: colors.surface.default }}>
        <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start' }}><FileUp size={space[8]} color={colors.text.primary} /><View style={{ flex: 1, gap: space[1] }}><MGText variant="title">Anexar evidências (opcional)</MGText><MGText variant="bodySmall" >Envie certificados, diplomas ou outros comprovantes da sua experiência.</MGText><MGText variant="caption" color="secondary">JPG, PNG ou PDF · até 10 MB por arquivo · máximo de 5 arquivos</MGText></View></View>
        <MGButton label="Selecionar arquivos" variant="secondary" disabled={fileBusy || evidence.length >= MAX_FILES} loading={readingFiles} onPress={() => { void selectFiles() }} />
        {readingFiles ? <MGText accessibilityLiveRegion="polite" variant="bodySmall" color="info">Lendo os arquivos selecionados…</MGText> : null}
        {evidence.map((attachment, index) => <View key={attachment.id ?? `${index}-${attachment.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}><View style={{ flex: 1 }}><MGText variant="bodySmall" style={{ flexShrink: 1 }}>{attachment.name}</MGText><MGText variant="caption" color="secondary">{fileSizeLabel(attachment.size)}</MGText></View><MGIconButton accessibilityLabel={`Remover ${attachment.name}`} disabled={!!busy || readingFiles} onPress={() => update('attachments', value.attachments.filter(item => item !== attachment))} icon={<Trash2 color={colors.feedback.error} size={space[5]} />} /></View>)}
        {fileError ? <MGText accessibilityRole="alert" color="error" variant="bodySmall">{fileError}</MGText> : null}
      </View>
      {!authenticated ? <View style={{ marginTop: space[5] }}><PasswordField ref={node => { inputs.current.password = node }} required label="Senha" value={password} autoComplete={registeredEmail ? 'current-password' : 'new-password'} textContentType={registeredEmail ? 'password' : 'newPassword'} editable={!busy} toggleDisabled={!!busy} onChangeText={setPassword} onBlur={() => touch('password')} error={fieldError('password')} helperText={registeredEmail ? 'Use a senha definida ao criar esta conta. Ela não é salva no rascunho.' : '8 ou mais caracteres, com maiúscula, minúscula, número e símbolo. A senha não é salva no rascunho.'} compact /></View> : null}
    </>
  )
  const notices = (
    <>
      {restored ? <MGText accessibilityLiveRegion="polite" variant="bodySmall" color="info">Rascunho recuperado. Continue de onde parou.</MGText> : null}
      {registeredEmail ? <MGText accessibilityLiveRegion="polite" variant="bodySmall" color="info">Sua conta já foi criada para {registeredEmail}. Use a senha cadastrada e toque em Continuar para salvar os dados atuais e abrir os serviços.</MGText> : null}
      {draftError ? <MGText accessibilityRole="alert" variant="bodySmall" color="error">{draftError}</MGText> : null}
    </>
  )
  const humanReview = <View style={{ flexDirection: 'row', gap: space[3], padding: space[4], borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.subtle, backgroundColor: colors.surface.default }}><ShieldCheck size={space[8]} color={colors.text.primary} /><View style={{ flex: 1, gap: space[1] }}><MGText variant="title">Validação feita por pessoas reais</MGText><MGText variant="bodySmall" >Seus dados, a foto do documento e as fotos dos seus trabalhos serão analisados pela nossa equipe. Continuar não torna seu perfil verificado.</MGText></View></View>
  const statusMessages = (
    <>
      {error ? <MGText accessibilityRole="alert" color="error" variant="bodySmall">{error}</MGText> : null}
      {busy ? <MGText accessibilityLiveRegion="polite" variant="bodySmall" color="secondary">{busy === 'draft' ? 'Salvando seu rascunho…' : 'Salvando seus dados…'}</MGText> : null}
      {formShown && types.isLoading ? <View accessibilityLabel="Carregando tipos de atuação" style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}><ActivityIndicator color={colors.action.link} /><MGText variant="bodySmall" color="secondary">Carregando tipos de atuação…</MGText></View> : null}
      {formShown && types.isError ? <View style={{ gap: space[2] }}><MGText accessibilityRole="alert" color="error" variant="bodySmall">Não foi possível carregar os tipos de atuação.</MGText><MGButton label="Tentar novamente" variant="secondary" loading={types.isFetching} onPress={() => { void types.refetch() }} /></View> : null}
      {formShown && !availableSelection.length ? <MGText variant="caption" color="secondary">Selecione pelo menos um tipo de atuação para continuar.</MGText> : null}
    </>
  )

  if (!authenticated) {
    // Plano 055, quadro A-Register-pro: passo 1 de 5 em `BandSheet`, com `StepProgress` e `StepFooter` sem voltar.
    return (
      <AuthTaskLayout
        testID="professional-register"
        scrollRef={authScrollRef}
        title="Vamos conhecer você"
        subtitle="Seus dados ajudam a validar seu perfil."
        onBack={busy ? undefined : onBack}
        illustration={<MGArtwork name="professional" width={96} height={112} />}
        footer={(
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border.subtle, backgroundColor: colors.surface.default }}>
            <View style={{ paddingHorizontal: space[4], paddingTop: space[2], gap: space[2] }}>{statusMessages}</View>
            <StepFooter
              testID="professional-register-footer"
              primaryLabel="Continuar"
              primaryDisabled={unavailable}
              loading={busy === 'continue'}
              primaryIcon={<ArrowRight size={space[5]} color={unavailable ? colors.state.disabledText : colors.text.inverse} />}
              onPrimary={() => { void save('continue') }}
              linkLabel="Salvar e terminar depois"
              onLink={saveDraft}
            />
          </View>
        )}
      >
        <StepProgress testID="professional-register-progress" current={1} total={5} label="Cadastro" nextLabel="Serviços a seguir" accessibilityLabel="Passo 1 de 5: Cadastro" />
        {initializing ? (
          <View accessibilityLabel="Carregando" style={{ paddingVertical: space[8], alignItems: 'center' }}><ActivityIndicator size="large" color={colors.action.primary} /></View>
        ) : (
          <>
            {notices}
            <View>{fields}</View>
            {humanReview}
            <MGText variant="caption" color="secondary">* Campos obrigatórios. Você pode salvar um rascunho e terminar depois.</MGText>
            {onLogin ? <MGButton label="Já tem uma conta? Entrar" variant="tertiary" fullWidth={false} disabled={!!busy} onPress={onLogin} style={{ alignSelf: 'center' }} /> : null}
          </>
        )}
      </AuthTaskLayout>
    )
  }

  // Retomada autenticada (tela 26, hub do profissional): mantém a faixa do hub; o progresso segue o mesmo "Passo 1 de 5" dos passos 2 a 5 (057).
  const titleRow = (
    <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
      <MGIconButton accessibilityLabel="Voltar" disabled={!!busy} icon={<ArrowLeft color={colors.text.primary} size={space[6]} />} onPress={onBack} style={{ minWidth: space[12], minHeight: space[12] }} />
      <MGText variant={compact ? 'subheading' : 'display'} style={{ flex: 1 }}>Cadastro profissional</MGText>
    </View>
  )
  const footer = (
    <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', gap: space[2] }}>
      {statusMessages}
      <View style={{ flexDirection: stackedActions ? 'column' : 'row', gap: space[2] }}>
        <View style={stackedActions ? { width: '100%' } : { flex: 1 }}><MGButton label="Salvar e sair" variant="secondary" disabled={draftBlocked} loading={busy === 'draft'} onPress={saveDraft} /></View>
        <View style={stackedActions ? { width: '100%' } : { flex: 1 }}><MGButton label="Continuar" disabled={unavailable} loading={busy === 'continue'} iconRight={<ArrowRight size={space[5]} color={colors.text.inverse} />} onPress={() => { void save('continue') }} /></View>
      </View>
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface.canvas }} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1, minHeight: 0 }} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
        <MGScreen safeArea={false} scrollable scrollRef={screenScrollRef} header={tealHeader ? 'teal' : 'plain'} headerSlot={tealHeader ? titleRow : undefined} loading={initializing || awaitingAccount} error={registration.isError ? getErrorMessage(registration.error) : null} onRetry={() => { void registration.refetch() }} footer={footer} contentStyle={{ paddingHorizontal: compact ? space[4] : space[6] }}>
          <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', gap: space[6], paddingTop: space[4] }}>
            {tealHeader ? null : titleRow}
            <StepProgress testID="professional-register-progress" current={1} total={5} label="Cadastro" nextLabel="Serviços a seguir" accessibilityLabel="Passo 1 de 5: Cadastro" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <View style={{ flex: 1, gap: space[2] }}>
                <MGText variant={compact ? 'heading' : 'display'}>Vamos conhecer você melhor!</MGText>
                <MGText color="secondary" variant={compact ? 'bodySmall' : 'body'}>Preencha seus dados profissionais para que possamos validar seu perfil.</MGText>
              </View>
              <View style={{ padding: space[2], borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.subtle, backgroundColor: colors.surface.default }}><MGArtwork name="professional" width={compact ? 92 : 144} height={compact ? 120 : 160} /></View>
            </View>
            {notices}
            <View style={{ padding: compact ? space[4] : space[6], gap: space[2], borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.subtle, backgroundColor: colors.surface.default, ...elevation.low }}>
              {fields}
            </View>
            {humanReview}
            <MGText variant="caption" color="secondary">* Campos obrigatórios. Você pode salvar um rascunho e terminar depois.</MGText>
          </View>
        </MGScreen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
