import { StyleSheet, View } from "react-native";
import { StackNavigationProp } from "@react-navigation/stack";
import axios from 'axios'
import { AuthStackParamList } from "../../navigation/types";
import { useLoginMutation } from "../../hooks/useAuth";
import { useGoogleSignInMutation } from "../../hooks/useGoogleAuth";
import GoogleSignInBtn from "../../components/shared/GoogleSignInBtn";
import AuthDivider from "../../components/shared/AuthDivider";
import { MGButton, MGText, MGTextField } from "../../design-system/components";
import { loginSchema } from "../../validators/auth.validator";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import z from "zod";
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useRuntime } from '../../context/RuntimeContext'
import { getErrorMessage } from '../../utils/error'
import AuthMilestoneLayout from '../../components/auth/AuthMilestoneLayout'
import AuthNotice from '../../components/auth/AuthNotice'
import PasswordField from '../../components/auth/PasswordField'

type LoginScreenNavigationProp = StackNavigationProp<AuthStackParamList, 'Login'>

type Props = {
    navigation: LoginScreenNavigationProp
}

// A API responde 401 para e-mail ou senha que não conferem: o erro vai também para junto dos campos.
function isCredentialError(error: unknown) {
    return axios.isAxiosError(error) && error.response?.status === 401
}

/** Plano 055, quadros A-Login e A-Login-erro: marco com faixa rosa e folha branca. */
export default function LoginScreen({navigation}: Props) {
    const {control, handleSubmit, formState: {errors}} = useForm<z.infer<typeof loginSchema>>({
        resolver: zodResolver(loginSchema),
        defaultValues: {
            email: '',
            password: '',
        },
    })
    const { mutate, isPending, error, reset } = useLoginMutation()
    const { mutate: signInWithGoogle, isPending: isGooglePending, error: googleError } = useGoogleSignInMutation()
    const { space } = useMGTheme();
    const runtime = useRuntime()
    const credentialError = isCredentialError(error)
    const handleLogin: SubmitHandler<z.infer<typeof loginSchema>> = (data) => {
        mutate(data)
    }
    // Editar um campo depois da recusa limpa o destaque de erro.
    const clearRequestError = () => { if (error) reset() }

    return (
        <AuthMilestoneLayout title="Acesse sua conta" subtitle="Que bom te ver de novo." testID="login">
            {error ? (
                <AuthNotice tone="error" testID="login-alert">
                    {credentialError ? `${getErrorMessage(error)}. Confira os dados e tente de novo.` : getErrorMessage(error)}
                </AuthNotice>
            ) : null}
            <View>
                <Controller
                    control={control}
                    name="email"
                    render={({field: {onChange, onBlur, value, ref}}) => (
                        <MGTextField
                            ref={ref}
                            label="E-mail"
                            placeholder="Digite seu e-mail"
                            onChangeText={(next) => { clearRequestError(); onChange(next) }}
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
                    name="password"
                    render={({field: {onChange, onBlur, value, ref}}) => (
                        <PasswordField
                            ref={ref}
                            label="Senha"
                            placeholder="Digite sua senha"
                            onChangeText={(next) => { clearRequestError(); onChange(next) }}
                            onBlur={onBlur}
                            value={value}
                            autoComplete="current-password"
                            textContentType="password"
                            onSubmitEditing={handleSubmit(handleLogin)}
                            error={errors.password?.message ?? (credentialError ? 'Confira o e-mail e a senha.' : undefined)}
                            compact
                        />
                    )}
                />
            </View>
            <MGButton
                label="Esqueci minha senha"
                variant="tertiary"
                fullWidth={false}
                disabled={isPending || isGooglePending}
                style={styles.inlineLink}
                onPress={() => navigation.navigate("ForgotPassword")}
            />
            <MGButton
                label="Entrar"
                size="lg"
                loading={isPending}
                disabled={isGooglePending}
                onPress={handleSubmit(handleLogin)}
            />
            {runtime.googleAuthEnabled && <><AuthDivider /><GoogleSignInBtn
                title="Entrar com Google"
                loading={isGooglePending}
                disabled={isPending}
                onPress={() => signInWithGoogle()}
            /></>}
            {googleError && (
                <MGText accessibilityRole="alert" variant="bodySmall" color="error">
                    {googleError.message}
                </MGText>
            )}
            <View style={[styles.spacer, { minHeight: space[2] }]} />
            <MGButton
                label="Não tem uma conta? Cadastre-se"
                variant="tertiary"
                disabled={isPending || isGooglePending}
                onPress={() => navigation.navigate("Welcome")}
            />
        </AuthMilestoneLayout>
    )
}

const styles = StyleSheet.create({
    inlineLink: {
        alignSelf: 'flex-start',
        paddingHorizontal: 0,
    },
    spacer: {
        flexGrow: 1,
    },
});
