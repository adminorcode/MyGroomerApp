import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import type { RouteProp } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import axios from 'axios'
import AuthNotice from '../../components/auth/AuthNotice'
import AuthTaskLayout from '../../components/auth/AuthTaskLayout'
import PasswordField from '../../components/auth/PasswordField'
import { MGButton, MGErrorState, MGIcon, MGText, MGTextField } from '../../design-system/components'
import MGArtwork from '../../design-system/components/MGArtwork'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useAcceptInvite, useInviteLookup } from '../../hooks/useAdminInvites'
import type { AuthStackParamList } from '../../navigation/types'
import { getErrorMessage } from '../../utils/error'
import { apiFieldError, INVITE_NAME_MAX, inviteNameError, passwordError } from '../admin/team/teamModel'
import { formatDay } from '../admin/users/adminUsersModel'

type Props = {
  navigation: StackNavigationProp<AuthStackParamList, 'AcceptInvite'>
  route: RouteProp<AuthStackParamList, 'AcceptInvite'>
}

const INVITE_NOT_VALID = 'Este convite não vale mais. Peça um novo convite a alguém da equipe.'

/** O convite usado, vencido, cancelado, substituído ou inexistente volta 410 com `code: invite_not_valid`. */
const isInviteGone = (error: unknown) => axios.isAxiosError(error) && error.response?.status === 410

/**
 * Link público do convite de admin (070, AC-03): `/convite/:token`, fora da sessão.
 * A pessoa confirma o nome, cria a senha pela regra do cadastro e entra direto na área de admin.
 */
export default function AcceptInviteScreen({ navigation, route }: Props) {
  const token = route.params?.token ?? ''
  const { colors, space } = useMGTheme()
  const lookup = useInviteLookup(token)
  const accept = useAcceptInvite()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState({ name: false, password: false })

  useEffect(() => {
    if (lookup.data?.name) setName(current => current || lookup.data!.name!)
  }, [lookup.data])

  const goToLogin = () => navigation.navigate('Login')
  const gone = !token || isInviteGone(lookup.error) || isInviteGone(accept.error)

  if (gone) {
    return (
      <AuthTaskLayout testID="accept-invite-invalid" title="Convite indisponível" illustration={<MGArtwork name="puppy" width={104} height={104} />}>
        <AuthNotice tone="error" testID="accept-invite-gone">{INVITE_NOT_VALID}</AuthNotice>
        <MGText variant="bodySmall" color="secondary">
          Cada link vale uma vez, por 7 dias. Um convite reenviado ou cancelado também deixa o link anterior sem efeito.
        </MGText>
        <MGButton label="Ir para o login" size="lg" onPress={goToLogin} />
      </AuthTaskLayout>
    )
  }

  if (lookup.isPending) {
    return (
      <AuthTaskLayout testID="accept-invite-loading" title="Convite para a equipe" illustration={<MGArtwork name="puppy" width={104} height={104} />}>
        <View style={[styles.center, { paddingVertical: space[8], gap: space[2] }]} accessibilityLabel="Conferindo o convite">
          <ActivityIndicator size="large" color={colors.action.primary} />
          <MGText variant="bodySmall" color="secondary">Conferindo o convite…</MGText>
        </View>
      </AuthTaskLayout>
    )
  }

  if (lookup.isError || !lookup.data) {
    return (
      <AuthTaskLayout testID="accept-invite-error" title="Convite para a equipe" illustration={<MGArtwork name="puppy" width={104} height={104} />}>
        <MGErrorState message={getErrorMessage(lookup.error)} onRetry={() => void lookup.refetch()} />
        <MGButton label="Ir para o login" variant="tertiary" onPress={goToLogin} />
      </AuthTaskLayout>
    )
  }

  const invite = lookup.data
  const nameError = apiFieldError(accept.error, 'name') ?? (touched.name ? inviteNameError(name) : null)
  const passError = apiFieldError(accept.error, 'password') ?? (touched.password ? passwordError(password) : null)
  const generalError = accept.isError && !isInviteGone(accept.error) && !apiFieldError(accept.error, 'name') && !apiFieldError(accept.error, 'password')
    ? getErrorMessage(accept.error)
    : null

  const submit = () => {
    setTouched({ name: true, password: true })
    if (inviteNameError(name) || passwordError(password)) return
    accept.mutate({ token, name: name.trim(), password })
  }

  return (
    <AuthTaskLayout
      testID="accept-invite"
      title="Entre para a equipe"
      subtitle="Crie sua senha para acessar a área de admin."
      illustration={<MGArtwork name="puppy" width={104} height={104} />}
    >
      {generalError ? <AuthNotice tone="error" testID="accept-invite-error-notice">{generalError}</AuthNotice> : null}
      <View testID="accept-invite-email" style={[styles.row, { gap: space[2], alignItems: 'flex-start' }]}>
        <MGIcon name="mail" size={18} color={colors.text.secondary} />
        <View style={styles.text}>
          <MGText variant="caption" color="secondary">Conta de admin para</MGText>
          <MGText variant="bodySmall" style={styles.email}>{invite.email}</MGText>
          <MGText variant="caption" color="secondary">{`Convite válido até ${formatDay(invite.expires_at)}.`}</MGText>
        </View>
      </View>
      <MGTextField
        testID="accept-invite-name"
        label="Seu nome"
        required
        value={name}
        maxLength={INVITE_NAME_MAX}
        autoCapitalize="words"
        autoComplete="name"
        editable={!accept.isPending}
        error={nameError ?? undefined}
        onChangeText={next => { if (accept.isError) accept.reset(); setName(next) }}
        onBlur={() => setTouched(current => ({ ...current, name: true }))}
        compact
      />
      <PasswordField
        testID="accept-invite-password"
        label="Senha"
        required
        placeholder="Crie sua senha"
        value={password}
        autoComplete="new-password"
        textContentType="newPassword"
        editable={!accept.isPending}
        toggleDisabled={accept.isPending}
        helperText="8 ou mais caracteres, com maiúscula, minúscula, número e símbolo."
        error={passError ?? undefined}
        onChangeText={next => { if (accept.isError) accept.reset(); setPassword(next) }}
        onBlur={() => setTouched(current => ({ ...current, password: true }))}
        onSubmitEditing={submit}
        compact
      />
      <MGButton testID="accept-invite-submit" label="Criar senha e entrar" size="lg" loading={accept.isPending} onPress={submit} />
      <MGButton label="Voltar ao login" variant="tertiary" disabled={accept.isPending} onPress={goToLogin} />
    </AuthTaskLayout>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
  email: { flexShrink: 1 },
})
