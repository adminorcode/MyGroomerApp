import {createStackNavigator} from '@react-navigation/stack'
import { AuthStackParamList } from './types'
import WelcomeScreen from "../screens/auth/WelcomeScreen";
import LoginScreen from "../screens/auth/LoginScreen";
import RegisterScreen from "../screens/auth/RegisterScreen";
import TutorRegisterScreen from "../screens/auth/TutorRegisterScreen";
import VerifyEmailScreen from '../screens/auth/VerifyEmailScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/auth/ResetPasswordScreen';
import AcceptInviteScreen from '../screens/auth/AcceptInviteScreen';

const Stack = createStackNavigator<AuthStackParamList>()

export default function AuthNavigator() {
    return (
        <Stack.Navigator
            initialRouteName="Login"
            screenOptions={{
                headerShown: false,
                // O card em tela cheia usa minHeight 100% e cresce com o formulário.
                // A altura do pai trava a coluna para o ScrollView voltar a rolar.
                cardStyle: { flex: 1, height: '100%', overflow: 'hidden' },
            }}
        >
            <Stack.Screen name="Welcome" component={WelcomeScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="TutorRegister" component={TutorRegisterScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
            <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
            {/* 070: convite de admin, fora da sessão. */}
            <Stack.Screen name="AcceptInvite" component={AcceptInviteScreen} />
        </Stack.Navigator>
    )
}
