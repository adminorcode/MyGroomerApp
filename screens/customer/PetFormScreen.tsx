import { Ref, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import axios from 'axios'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view'
import { AppAlert } from '../../utils/alert'
import { HomeStackParamList, ProfileStackParamList } from '../../navigation/types'
import { useCreatePet, usePet, useUpdatePet } from '../../hooks/usePets'
import { PetPhotoBody, toPetBody } from '../../services/pet.service'
import { pickPublicPhoto } from '../provider/publicProfilePhoto'
import { useRuntime } from '../../context/RuntimeContext'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { editWeightKg, formatWeightKg } from '../../utils/weight'
import { petFormSchema, PetFormInput, PetFormValues } from '../../validators/pet.validator'
import {
    Pet,
    PET_CARE_KINDS,
    PET_SIZES,
    PET_SPECIES,
    PET_VACCINATION_STATUSES,
    PetCareKind,
} from '../../types/pet.types'
import ScreenContainer from '../../components/shared/ScreenContainer'
import PetCareFields from '../../components/pet/PetCareFields'
import { MGButton, MGErrorState, MGIcon, MGIconButton, MGText, MGTextField, showToast } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { CheckboxRow, OptionCard } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { control, layout, space } from '../../constants/theme'
import { getErrorMessage } from '../../utils/error'
import { OTHER_SPECIES_MESSAGE } from '../../utils/serviceSpecies'

type PetFormParams = {
    petId?: string
    providerServiceId?: string
    customerLocation?: string
    customerLatitude?: number
    customerLongitude?: number
}

type Props = {
    navigation: StackNavigationProp<HomeStackParamList, 'PetForm'> | StackNavigationProp<ProfileStackParamList, 'PetForm'>
    route: RouteProp<HomeStackParamList, 'PetForm'> | RouteProp<ProfileStackParamList, 'PetForm'>
}

const SRD = 'SRD'
const AGE_MAX = 40

const emptyCare = () => Object.fromEntries(
    PET_CARE_KINDS.map((type) => [type.kind, { checked: false, detail: '' }]),
) as PetFormInput['care']

const emptyValues: PetFormInput = {
    name: '',
    species: '',
    breed: '',
    size: '',
    age_years: '',
    weight_kg: '',
    // D-02: vacinação obrigatória e sem resposta marcada por padrão.
    vaccination: '',
    care_nothing: false,
    care: emptyCare(),
}

/** AC-08: o pet salvo (inclusive o migrado) volta com as caixas marcadas e a vacinação como veio. */
function toFormValues(pet: Pet): PetFormInput {
    const care = emptyCare()
    for (const item of pet.care?.items ?? []) {
        if (care[item.kind]) care[item.kind] = { checked: true, detail: item.detail ?? '' }
    }
    return {
        name: pet.name,
        species: pet.species,
        breed: pet.breed,
        size: pet.size ?? '',
        age_years: String(pet.age_years),
        weight_kg: formatWeightKg(pet.weight_kg),
        vaccination: pet.vaccination_status ?? '',
        care_nothing: Boolean(pet.care?.nothing_to_report),
        care,
    }
}

const SIZE_ICON: Record<string, number> = { small: 16, medium: 22, large: 28 }

const SPECIES_ICON: Record<string, MGIconName> = { dog: 'dog', cat: 'cat', other: 'paw-print' }

// Ordem de rolagem até o primeiro erro: seção que contém cada campo.
type SectionKey = 'who' | 'size' | 'health'
const FIELD_SECTION: Record<string, SectionKey> = {
    name: 'who',
    species: 'who',
    breed: 'who',
    size: 'size',
    age_years: 'size',
    weight_kg: 'size',
    vaccination: 'health',
    care: 'health',
    care_nothing: 'health',
}
// Ordem visual dos erros. Campo de texto recebe foco; o resto rola até a seção e mostra um aviso.
const ERROR_ORDER = [
    'photo', 'name', 'species', 'breed', 'size', 'age_years', 'weight_kg', 'vaccination',
    ...PET_CARE_KINDS.map((type) => `care.${type.kind}.detail`), 'care',
]
const PHOTO_REQUIRED = 'Informe a foto do pet'
const FOCUSABLE = new Set(['name', 'breed', 'age_years', 'weight_kg', ...PET_CARE_KINDS.map((type) => `care.${type.kind}.detail`)])

export default function PetFormScreen({ navigation, route }: Props) {
    const params = (route.params ?? {}) as PetFormParams
    const petId = params.petId
    const runtime = useRuntime()
    const photoRequired = runtime.petPhotoRequired
    const providerServiceId = params.providerServiceId
    const { colors } = useMGTheme()
    const existing = usePet(petId)
    const { mutateAsync: createPet, isPending: isCreating } = useCreatePet()
    const { mutateAsync: updatePet, isPending: isUpdating } = useUpdatePet()
    const isPending = isCreating || isUpdating
    const [photo, setPhoto] = useState<PetPhotoBody | null>(null)
    const [photoError, setPhotoError] = useState<string | null>(null)
    const [careOpen, setCareOpen] = useState(false)
    const [nothingError, setNothingError] = useState<string | undefined>()
    const [srd, setSrd] = useState(false)
    const scrollRef = useRef<KeyboardAwareScrollView>(null)
    const sectionY = useRef<Record<SectionKey, number>>({ who: 0, size: 0, health: 0 })
    const storedPhoto = useAuthorizedImage(existing.data?.photo_id ? `/pets/${existing.data.id}/photo?v=${existing.data.photo_id}` : null)
    const { control, handleSubmit, reset, setError, setValue, setFocus, clearErrors, formState: { errors } } = useForm<PetFormInput, unknown, PetFormValues>({
        resolver: zodResolver(petFormSchema),
        defaultValues: emptyValues,
        // A tela escolhe o primeiro erro na ordem visual, inclusive os que não recebem foco.
        shouldFocusError: false,
    })
    const careNothing = useWatch({ control, name: 'care_nothing' })
    const species = useWatch({ control, name: 'species' })
    const isCat = species === 'cat'
    // Em 320 px, três opções em linha e idade ao lado do peso cortam o texto.
    const narrow = useWindowDimensions().width < 360

    useEffect(() => {
        if (!existing.data) return
        const values = toFormValues(existing.data)
        reset(values)
        setSrd(values.breed.trim().toUpperCase() === SRD)
        setCareOpen(values.care_nothing || PET_CARE_KINDS.some((type) => values.care[type.kind].checked))
    }, [existing.data, reset])

    useEffect(() => {
        if (!careNothing) setNothingError(undefined)
    }, [careNothing])

    const hasPhoto = Boolean(photo || storedPhoto || existing.data?.photo_url)
    const keptPhoto = () => Boolean(photo || existing.data?.has_photo || existing.data?.photo_url)

    const pickPhoto = async () => {
        try {
            const picked = await pickPublicPhoto()
            if (!picked) return
            setPhoto(picked)
            setPhotoError(null)
        } catch (error) {
            setPhotoError(getErrorMessage(error))
        }
    }

    const scrollToSection = (section: SectionKey) => {
        scrollRef.current?.scrollToPosition(0, Math.max(0, sectionY.current[section] - space[2]), true)
    }

    /** Leva ao primeiro erro: foca o campo de texto ou rola até a seção e avisa com a mensagem. */
    const revealFirstError = (found: Record<string, string | undefined>) => {
        const first = ERROR_ORDER.find((key) => found[key])
        if (!first) return
        if (FOCUSABLE.has(first)) {
            // Espera a seção "Outros cuidados" abrir antes de focar o detalhe.
            setTimeout(() => setFocus(first as keyof PetFormInput), 0)
            return
        }
        scrollToSection(first === 'photo' ? 'who' : FIELD_SECTION[first.split('.')[0]])
        showToast(found[first]!)
    }

    const toggleSrd = (next: boolean) => {
        setSrd(next)
        // SRD marcado grava "SRD" e desabilita o campo; desmarcado, o campo volta vazio.
        setValue('breed', next ? SRD : '', { shouldDirty: true, shouldValidate: Boolean(errors.breed) })
        if (next) clearErrors('breed')
    }

    const chooseSpecies = (next: string, onChange: (value: string) => void) => {
        onChange(next)
        // Gato não tem porte: limpar aqui faz a volta para cão pedir a escolha de novo.
        if (next !== 'cat') return
        setValue('size', '')
        clearErrors('size')
    }

    const onSubmit = async (values: PetFormValues) => {
        if (photoRequired && !keptPhoto()) {
            setPhotoError(PHOTO_REQUIRED)
            revealFirstError({ photo: PHOTO_REQUIRED })
            return
        }
        try {
            const body = toPetBody(values, photo)
            const saved = petId
                ? await updatePet({ petId, pet: body })
                : await createPet(body)
            const savedId = saved.data.id
            if (providerServiceId) {
                ;(navigation as StackNavigationProp<HomeStackParamList, 'PetForm'>).navigate('BookService', {
                    providerServiceId,
                    petId: savedId,
                    petStamp: Date.now(),
                    customerLocation: params.customerLocation,
                    customerLatitude: params.customerLatitude,
                    customerLongitude: params.customerLongitude,
                })
                return
            }
            navigation.goBack()
        } catch (error) {
            if (axios.isAxiosError(error) && Array.isArray(error.response?.data?.errors)) {
                const body = toPetBody(values, photo)
                const found: Record<string, string> = {}
                for (const issue of error.response.data.errors as { field?: string, message: string }[]) {
                    const field = String(issue.field ?? '')
                    if (field === 'photo' || field.startsWith('photo.')) {
                        setPhotoError(issue.message)
                        found.photo ??= issue.message
                        continue
                    }
                    if (field === 'vaccination_status') {
                        setError('vaccination', { message: issue.message })
                        found.vaccination ??= issue.message
                        continue
                    }
                    if (field === 'care.nothing_to_report' || field === 'care') {
                        setCareOpen(true)
                        setNothingError(issue.message)
                        found.care ??= issue.message
                        continue
                    }
                    const item = /^care\.items\.(\d+)\./.exec(field)
                    if (item) {
                        // A API indexa os itens enviados; o índice volta ao tipo da caixa.
                        const kind = body.care.items[Number(item[1])]?.kind as PetCareKind | undefined
                        if (kind) {
                            setCareOpen(true)
                            setError(`care.${kind}.detail`, { message: issue.message })
                            found[`care.${kind}.detail`] ??= issue.message
                            continue
                        }
                    }
                    if (field) {
                        setError(field as keyof PetFormInput, { message: issue.message })
                        found[field] ??= issue.message
                    }
                }
                revealFirstError(found)
                return
            }
            AppAlert.alert('Não foi possível salvar o pet', getErrorMessage(error))
        }
    }

    const onInvalid = (invalid: typeof errors) => {
        const found: Record<string, string | undefined> = {
            name: invalid.name?.message,
            species: invalid.species?.message,
            breed: invalid.breed?.message,
            size: invalid.size?.message,
            age_years: invalid.age_years?.message,
            weight_kg: invalid.weight_kg?.message,
            vaccination: invalid.vaccination?.message,
        }
        for (const type of PET_CARE_KINDS) found[`care.${type.kind}.detail`] = invalid.care?.[type.kind]?.detail?.message
        // Erro dentro de "Outros cuidados" abre a seção para o tutor ver o campo.
        if (invalid.care) setCareOpen(true)
        if (photoRequired && !keptPhoto()) {
            setPhotoError(PHOTO_REQUIRED)
            found.photo = PHOTO_REQUIRED
        }
        revealFirstError(found)
    }

    const title = petId ? 'Editar pet' : 'Cadastrar pet'
    const header = (
        <View style={styles.topBar}>
            <MGIconButton
                accessibilityLabel="Voltar"
                icon={<MGIcon name="chevron-left" size={22} color={colors.text.primary} />}
                onPress={() => navigation.goBack()}
            />
            <MGText variant="subheading" accessibilityRole="header" numberOfLines={1} style={styles.topTitle}>{title}</MGText>
        </View>
    )

    if (petId && existing.isLoading) {
        return (
            <ScreenContainer>
                {header}
                <View style={styles.centered}>
                    <ActivityIndicator accessibilityLabel="Carregando pet" size="large" color={colors.action.primary} />
                    <MGText>Carregando pet</MGText>
                </View>
            </ScreenContainer>
        )
    }

    if (petId && (existing.isError || !existing.data)) {
        return (
            <ScreenContainer>
                {header}
                <MGErrorState message="Não foi possível carregar este pet." onRetry={() => { void existing.refetch() }} />
            </ScreenContainer>
        )
    }

    const primaryLabel = providerServiceId ? 'Salvar e continuar agendamento' : 'Salvar'
    const card = [styles.card, { backgroundColor: colors.surface.default, borderColor: colors.border.subtle }]

    return (
        <ScreenContainer>
            {header}
            <KeyboardAwareScrollView
                ref={scrollRef}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.scroll}
                enableOnAndroid
            >
                <MGText variant="bodySmall" color="secondary" style={styles.intro}>Esses dados voltam no próximo agendamento</MGText>

                {/* 1. Quem é o pet */}
                <View style={styles.section} onLayout={(event) => { sectionY.current.who = event.nativeEvent.layout.y }}>
                    <MGText variant="title" accessibilityRole="header" style={styles.sectionTitle}>Quem é o pet</MGText>
                    <View style={card}>
                        <View style={styles.photoRow}>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={hasPhoto ? 'Trocar foto do pet' : 'Adicionar foto do pet'}
                                onPress={() => { void pickPhoto() }}
                                style={({ pressed }) => [
                                    styles.photo,
                                    {
                                        backgroundColor: pressed ? colors.surface.band : colors.surface.canvas,
                                        borderColor: photoError ? colors.feedback.error : colors.border.control,
                                        borderStyle: hasPhoto ? 'solid' : 'dashed',
                                        borderWidth: photoError ? 2 : 1,
                                    },
                                ]}
                            >
                                {photo ? (
                                    <Image accessibilityLabel="Foto selecionada" source={{ uri: `data:${photo.mime_type};base64,${photo.base64}` }} style={styles.photoImage} />
                                ) : storedPhoto || existing.data?.photo_url ? (
                                    <Image accessibilityLabel="Foto atual" source={{ uri: storedPhoto ?? existing.data?.photo_url ?? undefined }} style={styles.photoImage} />
                                ) : (
                                    <>
                                        <MGIcon name="camera" size={20} color={colors.text.secondary} />
                                        <MGText variant="caption" color="secondary" style={styles.photoLabel}>Foto</MGText>
                                    </>
                                )}
                            </Pressable>
                            <View style={styles.flex}>
                                <Controller
                                    control={control}
                                    name="name"
                                    render={({ field: { onChange, onBlur, value, ref } }) => (
                                        <MGTextField
                                            ref={ref}
                                            label="Nome"
                                            accessibilityLabel="Nome"
                                            required
                                            placeholder="Nome do pet"
                                            value={value}
                                            onChangeText={onChange}
                                            onBlur={onBlur}
                                            autoCapitalize="words"
                                            error={errors.name?.message}
                                            compact
                                        />
                                    )}
                                />
                            </View>
                        </View>
                        <View style={styles.photoNotes}>
                            <MGText variant="caption" color="secondary">
                                {photoRequired
                                    ? 'A foto é obrigatória. Selecione um JPG ou PNG.'
                                    : 'A foto é opcional neste ambiente de desenvolvimento.'}
                            </MGText>
                            {photo ? <MGText variant="caption">{photo.name}</MGText> : null}
                            {photoError ? <FieldError message={photoError} /> : null}
                        </View>
                        <Controller
                            control={control}
                            name="species"
                            render={({ field: { value, onChange } }) => (
                                <OptionGroup label="Espécie" error={errors.species?.message}>
                                    {PET_SPECIES.map((option) => (
                                        <OptionCard
                                            key={option.value}
                                            label={option.label}
                                            icon={SPECIES_ICON[option.value]}
                                            layout={narrow ? 'column' : 'row'}
                                            selected={value === option.value}
                                            onPress={() => chooseSpecies(option.value, onChange)}
                                        />
                                    ))}
                                </OptionGroup>
                            )}
                        />
                        {species === 'other' ? <Hint testID="pet-other-species" text={OTHER_SPECIES_MESSAGE} /> : null}
                        <View style={styles.field}>
                            <MGText variant="label">Raça *</MGText>
                            <Controller
                                control={control}
                                name="breed"
                                render={({ field: { onChange, onBlur, value, ref } }) => (
                                    <MGTextField
                                        ref={ref}
                                        label="Raça"
                                        accessibilityLabel="Raça"
                                        hideLabel
                                        icon="search"
                                        placeholder="Buscar raça"
                                        value={value}
                                        onChangeText={onChange}
                                        onBlur={onBlur}
                                        editable={!srd}
                                        error={errors.breed?.message}
                                        compact
                                    />
                                )}
                            />
                            <CheckboxRow
                                testID="pet-breed-srd"
                                label="Sem raça definida (SRD)"
                                checked={srd}
                                onChange={toggleSrd}
                            />
                        </View>
                    </View>
                </View>

                {/* 2. Porte e idade */}
                <View style={styles.section} onLayout={(event) => { sectionY.current.size = event.nativeEvent.layout.y }}>
                    <MGText variant="title" accessibilityRole="header" style={styles.sectionTitle}>{isCat ? 'Idade e peso' : 'Porte e idade'}</MGText>
                    <View style={card}>
                        {isCat ? null : (
                            <Controller
                                control={control}
                                name="size"
                                render={({ field: { value, onChange } }) => (
                                    <OptionGroup label="Porte" error={errors.size?.message}>
                                        {PET_SIZES.map((option) => (
                                            <OptionCard
                                                key={option.value}
                                                label={option.label}
                                                icon="dog"
                                                // Canvas: o ícone cresce com o porte.
                                                iconSize={SIZE_ICON[option.value]}
                                                layout="column"
                                                selected={value === option.value}
                                                onPress={() => onChange(option.value)}
                                            />
                                        ))}
                                    </OptionGroup>
                                )}
                            />
                        )}
                        {isCat ? null : <Hint text="O porte define o preço e a duração de cada serviço." />}
                        <View style={narrow ? styles.pairStacked : styles.pair}>
                            <View style={narrow ? undefined : styles.flex}>
                                <Controller
                                    control={control}
                                    name="age_years"
                                    render={({ field: { onChange, onBlur, value, ref } }) => (
                                        <AgeStepper ref={ref} value={value} onChange={onChange} onBlur={onBlur} error={errors.age_years?.message} />
                                    )}
                                />
                            </View>
                            <View style={narrow ? undefined : styles.flex}>
                                <Controller
                                    control={control}
                                    name="weight_kg"
                                    render={({ field: { onChange, onBlur, value, ref } }) => (
                                        <WeightField ref={ref} value={value} onChange={onChange} onBlur={onBlur} error={errors.weight_kg?.message} />
                                    )}
                                />
                            </View>
                        </View>
                    </View>
                </View>

                {/* 3. Saúde e 4. Outros cuidados */}
                <View style={styles.section} onLayout={(event) => { sectionY.current.health = event.nativeEvent.layout.y }}>
                    <MGText variant="title" accessibilityRole="header" style={styles.sectionTitle}>Saúde</MGText>
                    <View style={card}>
                        <Controller
                            control={control}
                            name="vaccination"
                            render={({ field: { value, onChange } }) => (
                                <OptionGroup label="Vacinação em dia" error={errors.vaccination?.message} role="radiogroup" testID="pet-vaccination">
                                    {PET_VACCINATION_STATUSES.map((option) => (
                                        <OptionCard
                                            key={option.value}
                                            label={option.label}
                                            // Coluna centraliza o texto como no canvas; a altura volta ao controle md.
                                            layout="column"
                                            selected={value === option.value}
                                            onPress={() => {
                                                onChange(option.value)
                                                clearErrors('vaccination')
                                            }}
                                            style={styles.vaccinationOption}
                                        />
                                    ))}
                                </OptionGroup>
                            )}
                        />
                        <MGText variant="caption" color="secondary" style={styles.vaccinationHint}>
                            O profissional pode pedir a carteira de vacinação no atendimento.
                        </MGText>
                        <PetCareFields
                            control={control}
                            setValue={setValue}
                            errors={errors}
                            open={careOpen}
                            onToggle={() => setCareOpen((open) => !open)}
                            nothingError={nothingError}
                        />
                    </View>
                </View>
            </KeyboardAwareScrollView>
            <View style={[styles.footer, { backgroundColor: colors.surface.default, borderTopColor: colors.border.subtle }]}>
                <MGButton
                    testID="pet-form-save"
                    label={primaryLabel}
                    size="lg"
                    loading={isPending}
                    onPress={() => {
                        if (photoRequired && !keptPhoto()) setPhotoError(PHOTO_REQUIRED)
                        void handleSubmit(onSubmit, onInvalid)()
                    }}
                />
            </View>
        </ScreenContainer>
    )
}

function Hint({ text, testID }: { text: string, testID?: string }) {
    const { colors } = useMGTheme()
    return (
        <View testID={testID} accessibilityLiveRegion="polite" style={styles.hint}>
            <MGIcon name="info" size={14} color={colors.support.strong} />
            <MGText variant="caption" style={[styles.flex, { color: colors.support.strong }]}>{text}</MGText>
        </View>
    )
}

function FieldError({ message }: { message: string }) {
    const { colors } = useMGTheme()
    return (
        <View accessibilityRole="alert" style={styles.error}>
            <MGIcon name="circle-alert" size={14} color={colors.feedback.error} />
            <MGText variant="caption" color="error" style={styles.flex}>{message}</MGText>
        </View>
    )
}

function OptionGroup({
    label,
    error,
    children,
    role = 'radiogroup',
    testID,
}: {
    label: string
    error?: string
    children: React.ReactNode
    role?: 'radiogroup'
    testID?: string
}) {
    return (
        <View testID={testID} style={styles.field}>
            <MGText variant="label">{`${label} *`}</MGText>
            <View accessibilityRole={role} accessibilityLabel={label} style={styles.options}>
                {children}
            </View>
            {error ? <FieldError message={error} /> : null}
        </View>
    )
}

/** Idade com menos e mais (canvas). O campo segue digitável e com a validação de antes. */
function AgeStepper({ value, onChange, onBlur, error, ref }: { value: string, onChange: (value: string) => void, onBlur: () => void, error?: string, ref?: Ref<TextInput> }) {
    const { colors } = useMGTheme()
    const current = /^\d+$/.test(value.trim()) ? Number(value.trim()) : null
    const step = (delta: number) => {
        const base = current ?? (delta > 0 ? 0 : 1)
        onChange(String(Math.min(AGE_MAX, Math.max(0, base + delta))))
    }
    return (
        <View style={styles.ageField}>
            <MGText variant="label">Idade (anos) *</MGText>
            <View style={styles.stepper}>
                <MGIconButton
                    accessibilityLabel="Diminuir idade"
                    disabled={current !== null && current <= 0}
                    icon={<MGIcon name="minus" size={18} strokeWidth={2.2} color={current !== null && current <= 0 ? colors.state.disabledText : colors.action.link} />}
                    onPress={() => step(-1)}
                />
                <View style={styles.flex}>
                    <MGTextField
                        ref={ref}
                        label="Idade (anos)"
                        accessibilityLabel="Idade (anos)"
                        hideLabel
                        placeholder="0"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType="number-pad"
                        // A mensagem fica abaixo do grupo (a coluna é estreita); o contorno marca o erro como nos demais campos.
                        style={[styles.ageInput, error ? { borderWidth: 2, borderColor: colors.feedback.error } : null]}
                        compact
                    />
                </View>
                <MGIconButton
                    accessibilityLabel="Aumentar idade"
                    disabled={current !== null && current >= AGE_MAX}
                    icon={<MGIcon name="plus" size={18} strokeWidth={2.2} color={current !== null && current >= AGE_MAX ? colors.state.disabledText : colors.action.link} />}
                    onPress={() => step(1)}
                />
            </View>
            {error ? <FieldError message={error} /> : null}
        </View>
    )
}

function WeightField({ value, onChange, onBlur, error, ref }: { value: string, onChange: (value: string) => void, onBlur: () => void, error?: string, ref?: Ref<TextInput> }) {
    const [selection, setSelection] = useState<{ start: number, end: number }>()
    const lastKey = useRef('')
    return (
        <MGTextField
            ref={ref}
            label="Peso (kg)"
            accessibilityLabel="Peso (kg)"
            required
            placeholder="0,0"
            value={value}
            keyboardType="decimal-pad"
            autoCorrect={false}
            selection={selection}
            onKeyPress={event => { lastKey.current = event.nativeEvent.key }}
            onSelectionChange={event => setSelection(event.nativeEvent.selection)}
            onChangeText={next => {
                const edited = editWeightKg(value ?? '', next, lastKey.current === 'Delete')
                lastKey.current = ''
                onChange(edited.value)
                setSelection({ start: edited.caret, end: edited.caret })
            }}
            onBlur={onBlur}
            error={error}
            compact
        />
    )
}

const PHOTO_SIZE = 64

const styles = StyleSheet.create({
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
        minHeight: 56,
        marginHorizontal: -space[2],
    },
    topTitle: {
        flex: 1,
        minWidth: 0,
    },
    intro: {
        paddingHorizontal: space[1],
        marginBottom: space[4],
    },
    scroll: {
        paddingTop: space[2],
        paddingBottom: space[6],
        gap: space[4],
    },
    section: {
        gap: space[2],
    },
    sectionTitle: {
        paddingHorizontal: space[1],
    },
    card: {
        borderWidth: 1,
        borderRadius: 12,
        padding: space[4],
        gap: space[4],
    },
    centered: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[2],
    },
    photoRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: space[3],
    },
    photo: {
        width: PHOTO_SIZE,
        height: PHOTO_SIZE,
        borderRadius: PHOTO_SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        gap: 2,
    },
    photoImage: {
        width: PHOTO_SIZE,
        height: PHOTO_SIZE,
    },
    photoLabel: {
        fontWeight: '600',
    },
    photoNotes: {
        gap: space[1],
        marginTop: -space[2],
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    field: {
        gap: space[2],
    },
    options: {
        flexDirection: 'row',
        gap: space[2],
    },
    vaccinationOption: {
        minHeight: control.md.height,
    },
    vaccinationHint: {
        marginTop: -space[2],
    },
    hint: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1.5],
        marginTop: -space[2],
    },
    pairStacked: {
        gap: space[3],
    },
    pair: {
        flexDirection: 'row',
        gap: space[3],
        alignItems: 'flex-start',
    },
    stepper: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
    },
    ageField: {
        gap: space[1],
    },
    ageInput: {
        textAlign: 'center',
    },
    error: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
    },
    footer: {
        marginHorizontal: -layout.screenPadding,
        paddingTop: space[3],
        paddingHorizontal: space[4],
        paddingBottom: space[4],
        borderTopWidth: 1,
    },
})
