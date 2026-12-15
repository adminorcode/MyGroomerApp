import { ScrollView, StyleSheet, View } from "react-native";
import { RouteProp } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthStackParamList } from "../../navigation/types";
import { MGButton } from "../../design-system/components";
import MGArtwork from '../../design-system/components/MGArtwork';
import { SuccessHero } from '../../design-system/patterns';
import { useMGTheme } from '../../design-system/theme/useMGTheme';
import { resetPasswordSchema } from "../../validators/auth.validator";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import z from "zod";
import { useResetPasswordMutation } from "../../hooks/useAuth";
import { getErrorMessage } from "../../utils/error";
import AuthTaskLayout from '../../components/auth/AuthTaskLayout';
import AuthNotice from '../../components/auth/AuthNotice';
import PasswordField from '../../components/auth/PasswordField';
import { AUTH_COLUMN } from '../../components/auth/AuthMilestoneLayout';

// Quadro A-ResetPassword-ok: check rosa (Lucide "check", traço 2,4, #C42D6F) no círculo branco do SuccessHero.
// O SuccessHero recebe imagem, não ícone; o PNG @3x reproduz o ícone do canvas.
const SUCCESS_CHECK = require('../../components/auth/success-check.png');

type ResetPasswordNavigationProp = StackNavigationProp<AuthStackParamList, "ResetPassword">;
type ResetPasswordRouteProp = RouteProp<AuthStackParamList, "ResetPassword">;

type Props = {
    navigation: ResetPasswordNavigationProp;
    route: ResetPasswordRouteProp;
};

/** Plano 055, quadros A-ResetPassword (`BandSheet`) e A-ResetPassword-ok (`SuccessHero`). */
export default function ResetPasswordScreen({ navigation, route }: Props) {
    const { control, handleSubmit, formState: { errors } } = useForm<z.infer<typeof resetPasswordSchema>>({
        resolver: zodResolver(resetPasswordSchema),
        defaultValues: { password: "" },
    });
    const { mutate, isPending, error, isSuccess } = useResetPasswordMutation();
    const { colors } = useMGTheme();

    const handleReset: SubmitHandler<z.infer<typeof resetPasswordSchema>> = (values) => {
        mutate({ token: route.params.token, password: values.password });
    };

    if (isSuccess) {
        return (
            <SafeAreaView style={[styles.fill, { backgroundColor: colors.action.primary }]} edges={['top', 'left', 'right']}>
                <ScrollView style={[styles.fill, { backgroundColor: colors.surface.default }]} contentContainerStyle={styles.grow}>
                    <View accessibilityLiveRegion="polite" aria-live="polite" style={styles.grow}>
                        <SuccessHero
                            testID="reset-password-success"
                            title="Senha redefinida"
                            illustration={SUCCESS_CHECK}
                            message="Pronto. Use a nova senha para entrar na sua conta."
                        >
                            <View style={styles.column}>
                                <MGButton label="Ir para o login" size="lg" onPress={() => navigation.navigate("Login")} />
                            </View>
                        </SuccessHero>
                    </View>
                </ScrollView>
            </SafeAreaView>
        );
    }

    return (
        <AuthTaskLayout
            testID="reset-password"
            title="Crie uma nova senha"
            subtitle="Use uma que você não usou antes."
            illustration={<MGArtwork name="puppy" width={104} height={104} />}
        >
            {error && (
                <AuthNotice tone="error" testID="reset-password-error">
                    {getErrorMessage(error)}
                </AuthNotice>
            )}
            <Controller
                control={control}
                name="password"
                render={({ field: { onChange, onBlur, value, ref } }) => (
                    <PasswordField
                        ref={ref}
                        label="Nova senha"
                        placeholder="Digite a nova senha"
                        onChangeText={onChange}
                        onBlur={onBlur}
                        value={value}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        toggleDisabled={isPending}
                        onSubmitEditing={handleSubmit(handleReset)}
                        helperText="8 ou mais caracteres, com maiúscula, minúscula, número e símbolo."
                        error={errors.password?.message}
                        compact
                    />
                )}
            />
            <MGButton label="Redefinir senha" size="lg" loading={isPending} onPress={handleSubmit(handleReset)} />
            <MGButton label="Voltar ao login" variant="tertiary" disabled={isPending} onPress={() => navigation.navigate('Login')} />
        </AuthTaskLayout>
    );
}

const styles = StyleSheet.create({
    fill: { flex: 1, minHeight: 0 },
    grow: { flexGrow: 1 },
    column: { width: '100%', maxWidth: AUTH_COLUMN, alignSelf: 'center' },
});
