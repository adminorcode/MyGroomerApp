import { StackNavigationProp } from "@react-navigation/stack";
import { AuthStackParamList } from "../../navigation/types";
import { MGButton } from "../../design-system/components";
import { ProfileRoleSelector } from '../../design-system/patterns';
import AuthMilestoneLayout from '../../components/auth/AuthMilestoneLayout';

type WelcomeScreenNavigationProp = StackNavigationProp<AuthStackParamList, "Welcome">;

type Props = {
    navigation: WelcomeScreenNavigationProp;
};

/** Plano 055, quadro A-Welcome: marco com faixa rosa, mascote branco e escolha de perfil. */
export default function WelcomeScreen({ navigation }: Props) {
    return (
        <AuthMilestoneLayout variant="hero" testID="welcome">
            <ProfileRoleSelector
                onSelectTutor={() => navigation.navigate('TutorRegister')}
                onSelectGroomer={() => navigation.navigate('Register')}
            />
            <MGButton
                label="Já tem uma conta? Entrar"
                variant="tertiary"
                onPress={() => navigation.popTo("Login")}
            />
        </AuthMilestoneLayout>
    );
}
