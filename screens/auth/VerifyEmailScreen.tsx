import { useEffect, useRef } from 'react'
import { View, StyleSheet, ActivityIndicator } from 'react-native'
import { useRoute } from '@react-navigation/native'
import { Mail, MailCheck } from 'lucide-react-native'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { MGButton, MGErrorState, MGText } from '../../design-system/components'
import { StackNavigationProp } from '@react-navigation/stack'
import { AuthStackParamList } from '../../navigation/types'
import { useVerifyEmailMutation } from '../../hooks/useAuth'
import { getErrorMessage } from '../../utils/error'
import AuthMilestoneLayout from '../../components/auth/AuthMilestoneLayout'
import axios from 'axios'

type Props = {
    navigation: StackNavigationProp<AuthStackParamList, 'VerifyEmail'>
}

// A API responde 404 quando o token não corresponde a nenhuma conta (link inválido ou já usado).
// Mostra o texto de link expirado já existente nesta tela, em vez da mensagem técnica da API.
function verifyErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error) && error.response?.status === 404) return 'O link pode ter expirado.'
    return getErrorMessage(error)
}

/** Plano 055, quadro A-VerifyEmail: marco com faixa rosa nos quatro estados da verificação. */
export default function VerifyEmailScreen({ navigation }: Props) {
    const route = useRoute()
    const { mutate, isPending, isSuccess, isError, error } = useVerifyEmailMutation()
    const { colors, space, radius } = useMGTheme();

    const params = route.params as { token?: string; email?: string } | undefined
    const email = params?.email?.trim()
    const hasMutated = useRef(false)
    useEffect(() => {
        // extract token from deep link params
        if (params?.token && !hasMutated.current) {
            mutate({ token: params.token })
            hasMutated.current = true
        }
    }, [params?.token])


    useEffect(()=>{
        if (isSuccess) {
            const timer = setTimeout(() => {
                navigation.navigate('Login')
            }, 2000)
            return () => clearTimeout(timer)
        }
    }, [isSuccess])

    const band = isPending
        ? { title: 'Quase lá', subtitle: 'Estamos confirmando sua conta.' }
        : isError
            ? { title: 'Link de verificação', subtitle: 'Não conseguimos confirmar sua conta.' }
            : isSuccess
                ? { title: 'E-mail verificado!', subtitle: 'Sua conta está pronta. Você já pode entrar.' }
                : { title: 'Confira seu e-mail', subtitle: 'Conta criada. Falta só um passo.' }
    const box = { gap: space[3], padding: space[4], borderRadius: radius.lg }

    return (
        <AuthMilestoneLayout title={band.title} subtitle={band.subtitle} testID="verify-email">
            <View style={styles.status} accessibilityLiveRegion="polite">
                {isPending ? (
                    <View testID="verify-email-status" style={[styles.row, box, { backgroundColor: colors.surface.band }]}>
                        <ActivityIndicator accessibilityLabel="Verificando e-mail" color={colors.action.primary} />
                        <MGText style={styles.flex}>Verificando seu e-mail...</MGText>
                    </View>
                ) : isError ? (
                    <MGErrorState
                        message={error ? verifyErrorMessage(error) : 'O link pode ter expirado.'}
                        onRetry={() => navigation.navigate('Login')}
                        retryLabel="Voltar ao login"
                    />
                ) : isSuccess ? (
                    <View testID="verify-email-status" accessibilityRole="alert" style={[styles.row, box, { backgroundColor: colors.feedback.successSurface }]}>
                        <MailCheck size={space[6]} color={colors.feedback.success} />
                        <MGText color="success" style={styles.flex}>Tudo certo. Vamos abrir a entrada em instantes.</MGText>
                    </View>
                ) : (
                    <View testID="verify-email-status" style={[styles.row, box, { backgroundColor: colors.surface.supportSubtle }]}>
                        <Mail size={space[6]} color={colors.support.strong} />
                        {email ? (
                            <MGText style={styles.flex}>
                                Enviamos um link de verificação para <MGText variant="title">{email}</MGText>. Toque nele para confirmar a conta.
                            </MGText>
                        ) : (
                            <MGText style={styles.flex}>Enviamos um link de verificação para o seu e-mail. Toque nele para confirmar a conta.</MGText>
                        )}
                    </View>
                )}
            </View>
            {!isPending && !isError ? (
                <>
                    {isSuccess ? null : (
                        <MGText variant="bodySmall" color="secondary">Não chegou? Confira a caixa de spam ou de promoções.</MGText>
                    )}
                    <MGButton
                        label={isSuccess ? 'Entrar' : 'Voltar ao login'}
                        size="lg"
                        variant={isSuccess ? 'primary' : 'secondary'}
                        onPress={() => navigation.navigate('Login')}
                    />
                </>
            ) : null}
        </AuthMilestoneLayout>
    )
}

const styles = StyleSheet.create({
    status: { width: '100%' },
    row: { flexDirection: 'row', alignItems: 'flex-start' },
    flex: { flex: 1, minWidth: 0 },
})
