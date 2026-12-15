import { StackNavigationProp } from "@react-navigation/stack";
import { AuthStackParamList } from "../../navigation/types";
import { MGButton, MGText, MGTextField } from "../../design-system/components";
import MGArtwork from '../../design-system/components/MGArtwork';
import { forgotPasswordSchema } from "../../validators/auth.validator";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import z from "zod";
import { useForgotPasswordMutation } from "../../hooks/useAuth";
import { getErrorMessage } from "../../utils/error";
import AuthTaskLayout from '../../components/auth/AuthTaskLayout';
import AuthNotice from '../../components/auth/AuthNotice';

type ForgotPasswordNavigationProp = StackNavigationProp<AuthStackParamList, "ForgotPassword">;

type Props = {
    navigation: ForgotPasswordNavigationProp;
};

/** Plano 055, quadro A-ForgotPassword: tarefa em `BandSheet`. */
export default function ForgotPasswordScreen({ navigation }: Props) {
    const { control, handleSubmit, formState: { errors } } = useForm<z.infer<typeof forgotPasswordSchema>>({
        resolver: zodResolver(forgotPasswordSchema),
        defaultValues: { email: "" },
    });
    const { mutate, isPending, error, isSuccess, data } = useForgotPasswordMutation();

    const handleForgot: SubmitHandler<z.infer<typeof forgotPasswordSchema>> = (values) => {
        mutate(values.email);
    };

    const waitingForEmail = isSuccess && !data?.reset_token;

    return (
        <AuthTaskLayout
            testID="forgot-password"
            title="Esqueci minha senha"
            subtitle="Acontece. A gente te ajuda."
            onBack={isPending ? undefined : () => navigation.navigate('Login')}
            illustration={<MGArtwork name="puppy" width={104} height={104} />}
        >
            <MGText variant="bodySmall" color="secondary">
                Informe o e-mail da sua conta. Vamos enviar um link para criar uma senha nova.
            </MGText>
            {waitingForEmail && (
                <AuthNotice tone="success" testID="forgot-password-sent">
                    {data?.message ?? "E-mail de redefinição de senha enviado"}
                </AuthNotice>
            )}
            {error && (
                <AuthNotice tone="error" testID="forgot-password-error">
                    {getErrorMessage(error)}
                </AuthNotice>
            )}
            <Controller
                control={control}
                name="email"
                render={({ field: { onChange, onBlur, value, ref } }) => (
                    <MGTextField
                        ref={ref}
                        label="E-mail"
                        placeholder="Digite seu e-mail"
                        onChangeText={onChange}
                        onBlur={onBlur}
                        value={value}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        textContentType="emailAddress"
                        onSubmitEditing={handleSubmit(handleForgot)}
                        error={errors.email?.message}
                        compact
                    />
                )}
            />
            <MGButton label="Enviar link" size="lg" loading={isPending} onPress={handleSubmit(handleForgot)} />
            <MGButton label="Voltar ao login" variant="tertiary" disabled={isPending} onPress={() => navigation.navigate('Login')} />
        </AuthTaskLayout>
    );
}
