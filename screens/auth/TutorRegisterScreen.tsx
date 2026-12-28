import { useEffect, useRef } from "react";
import { View } from "react-native";
import { StackNavigationProp } from "@react-navigation/stack";
import { AuthStackParamList } from "../../navigation/types";
import { MGButton, MGText, MGTextField, showToast } from "../../design-system/components";
import { CheckboxRow } from "../../design-system/patterns";
import { MGArtworkDuo } from '../../design-system/components/MGArtwork';
import { useMGTheme } from "../../design-system/theme/useMGTheme";
import { tutorRegisterSchema } from "../../validators/auth.validator";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, SubmitErrorHandler, SubmitHandler, useForm } from "react-hook-form";
import z from "zod";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { useRegisterMutation } from "../../hooks/useAuth";
import { useGoogleSignInMutation } from "../../hooks/useGoogleAuth";
import GoogleSignInBtn from "../../components/shared/GoogleSignInBtn";
import AuthDivider from "../../components/shared/AuthDivider";
import { Role } from "../../types/auth.types";
import { useRuntime } from "../../context/RuntimeContext";
import { getErrorMessage } from "../../utils/error";
import AuthTaskLayout from '../../components/auth/AuthTaskLayout';
import AuthNotice from '../../components/auth/AuthNotice';
import PasswordField from '../../components/auth/PasswordField';
import PhoneField from '../../components/auth/PhoneField';
import { isValidBrazilPhone, phoneToE164 } from '../../components/auth/phoneMask';

type TutorRegisterNavigationProp = StackNavigationProp<AuthStackParamList, "TutorRegister">;

type Props = {
    navigation: TutorRegisterNavigationProp;
};

// AC-mascara: o formulário guarda os dígitos locais do telefone, mostrados com a máscara
// "(11) 91234-5678", e envia em E.164 (+55…), o formato que a API e o `tutorRegisterSchema` aceitam.
// A regra de celular/fixo com DDD é a mesma do cadastro profissional.
const tutorFormSchema = tutorRegisterSchema.extend({
    phone_number: z.string({ error: 'O telefone é obrigatório' })
        .min(1, 'O telefone é obrigatório')
        .refine(isValidBrazilPhone, { message: 'Informe um telefone brasileiro válido com DDD.' }),
});

type TutorFormValues = z.infer<typeof tutorFormSchema>;

/** Plano 055, quadro A-TutorRegister: tarefa em `BandSheet`, com CTA fixo no rodapé. */
export default function TutorRegisterScreen({ navigation }: Props) {
    const { control, handleSubmit, formState: { errors } } = useForm<TutorFormValues>({
        resolver: zodResolver(tutorFormSchema),
        defaultValues: {
            name: "",
            email: "",
            password: "",
            phone_number: "",
            accepted_terms: false,
        },
    });
    const { mutate, isPending, error } = useRegisterMutation();
    const runtime = useRuntime();
    const { mutate: signInWithGoogle, isPending: isGooglePending, error: googleError } = useGoogleSignInMutation();
    const { colors, space } = useMGTheme();
    const scrollRef = useRef<KeyboardAwareScrollView>(null);
    // Posição da caixa de consentimento dentro do conteúdo rolável (onLayout).
    const consentY = useRef(0);

    const handleRegister: SubmitHandler<TutorFormValues> = (data) => {
        mutate({ ...data, phone_number: phoneToE164(data.phone_number), role: Role.CUSTOMER });
    };

    // O consentimento fica abaixo da dobra: ao falhar nele, rola até a caixa para o erro aparecer.
    // Campo de texto com erro recebe o foco do react-hook-form, e ele vem antes da caixa.
    // Só a caixa com erro: rola até ela, que não recebe foco, e avisa.
    const handleInvalid: SubmitErrorHandler<TutorFormValues> = (formErrors) => {
        const terms = formErrors.accepted_terms;
        if (!terms || Object.keys(formErrors).length > 1) return;
        if (terms.message) showToast(terms.message);
        scrollRef.current?.scrollToPosition(0, Math.max(0, consentY.current - space[12]), true);
    };

    const submit = handleSubmit(handleRegister, handleInvalid);

    // O aviso de erro da API fica no topo da folha: rola até ele.
    useEffect(() => {
        if (error) scrollRef.current?.scrollToPosition(0, 0, true);
    }, [error]);

    return (
        <AuthTaskLayout
            testID="tutor-register"
            title="Criar minha conta"
            subtitle="Cuidado para o seu pet, sem sair de casa."
            onBack={isPending ? undefined : () => navigation.goBack()}
            illustration={<MGArtworkDuo dog="welcome" cat="cat" width={116} />}
            scrollRef={scrollRef}
            footer={(
                <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[4], gap: space[1], borderTopWidth: 1, borderTopColor: colors.border.subtle, backgroundColor: colors.surface.default }}>
                    <MGButton label="Criar conta" size="lg" loading={isPending} onPress={submit} />
                    <MGButton label="Já tem uma conta? Entrar" variant="tertiary" disabled={isPending || isGooglePending} onPress={() => navigation.navigate('Login')} />
                </View>
            )}
        >
            {error && (
                <AuthNotice tone="error" testID="tutor-register-error">
                    {getErrorMessage(error)}
                </AuthNotice>
            )}
            <View>
                <Controller
                    control={control}
                    name="name"
                    render={({ field: { onChange, onBlur, value, ref } }) => (
                        <MGTextField
                            ref={ref}
                            label="Nome completo"
                            placeholder="Digite seu nome"
                            onChangeText={onChange}
                            onBlur={onBlur}
                            value={value}
                            autoCapitalize="words"
                            autoCorrect={false}
                            autoComplete="name"
                            textContentType="name"
                            error={errors.name?.message}
                        />
                    )}
                />
                <Controller
                    control={control}
                    name="email"
                    render={({ field: { onChange, onBlur, value, ref } }) => (
                        <MGTextField
                            ref={ref}
                            label="E-mail"
                            placeholder="seuemail@exemplo.com"
                            onChangeText={onChange}
                            onBlur={onBlur}
                            value={value}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="email"
                            textContentType="emailAddress"
                            error={errors.email?.message}
                        />
                    )}
                />
                <Controller
                    control={control}
                    name="phone_number"
                    render={({ field: { onChange, onBlur, value, ref } }) => (
                        <PhoneField
                            ref={ref}
                            value={value}
                            onChange={onChange}
                            onBlur={onBlur}
                            error={errors.phone_number?.message}
                        />
                    )}
                />
                <Controller
                    control={control}
                    name="password"
                    render={({ field: { onChange, onBlur, value, ref } }) => (
                        <PasswordField
                            ref={ref}
                            label="Senha"
                            placeholder="Crie uma senha"
                            onChangeText={onChange}
                            onBlur={onBlur}
                            value={value}
                            autoComplete="new-password"
                            textContentType="newPassword"
                            toggleDisabled={isPending}
                            helperText="8 ou mais caracteres, com maiúscula, minúscula, número e símbolo."
                            error={errors.password?.message}
                            compact
                        />
                    )}
                />
            </View>
            <Controller
                control={control}
                name="accepted_terms"
                render={({ field: { onChange, value } }) => (
                    <View onLayout={(event) => { consentY.current = event.nativeEvent.layout.y }}>
                        <CheckboxRow
                            testID="tutor-register-consent"
                            label="Aceito os termos e a política de privacidade"
                            checked={value}
                            disabled={isPending}
                            onChange={onChange}
                        />
                        {errors.accepted_terms?.message && (
                            <MGText variant="caption" color="error" accessibilityLiveRegion="polite">{errors.accepted_terms.message}</MGText>
                        )}
                    </View>
                )}
            />
            {runtime.googleAuthEnabled && <>
                <AuthDivider />
                <GoogleSignInBtn
                    title="Cadastrar com Google"
                    loading={isGooglePending}
                    disabled={isPending}
                    onPress={() => signInWithGoogle()}
                />
            </>}
            {googleError && (
                <MGText accessibilityRole="alert" variant="bodySmall" color="error">
                    {googleError.message}
                </MGText>
            )}
        </AuthTaskLayout>
    );
}
