import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { z } from 'zod'
import AuthNotice from '../../../components/auth/AuthNotice'
import PhoneField from '../../../components/auth/PhoneField'
import { isValidBrazilPhone, phoneDigits, phoneToE164 } from '../../../components/auth/phoneMask'
import { MGButton, MGChip, MGIcon, MGText, MGTextField } from '../../../design-system/components'
import { useMGTheme } from '../../../design-system/theme/useMGTheme'
import { useUpdateAdminUser } from '../../../hooks/useAdminUsers'
import type { AdminUserDetail, AdminUserRole, AdminUserUpdateInput } from '../../../services/adminUsers.service'
import { AppAlert } from '../../../utils/alert'
import { getErrorMessage } from '../../../utils/error'
import { ADDRESS_MAX, NAME_MAX, REASON_MAX, reasonError, ROLE_LABEL } from './adminUsersModel'

type Props = {
  user: AdminUserDetail
  onCancel: () => void
  onDone: (changed: string[]) => void
}

type Form = { name: string, email: string, phone: string, address: string, role: AdminUserRole, reason: string }
type Errors = Partial<Record<keyof Form, string>>

const emailSchema = z.email()

/** Mesmas regras da API (075): nome, e-mail, telefone BR com máscara, endereço e motivo. */
function validate(form: Form): Errors {
  const errors: Errors = {}
  const name = form.name.trim()
  if (!name) errors.name = 'Informe o nome.'
  else if (name.length > NAME_MAX) errors.name = `O nome vai até ${NAME_MAX} caracteres.`
  if (!emailSchema.safeParse(form.email.trim()).success) errors.email = 'Informe um e-mail válido.'
  if (form.phone) {
    if (!isValidBrazilPhone(form.phone)) errors.phone = 'Informe um telefone brasileiro válido com DDD.'
  } else if (form.role === 'customer') {
    errors.phone = 'Tutor precisa de um telefone de contato.'
  }
  if (form.address.trim().length > ADDRESS_MAX) errors.address = `O endereço vai até ${ADDRESS_MAX} caracteres.`
  const reason = reasonError(form.reason)
  if (reason) errors.reason = reason
  return errors
}

/** Só os campos que mudaram, no formato da API. */
function diff(user: AdminUserDetail, form: Form): Omit<AdminUserUpdateInput, 'reason'> {
  const changes: Omit<AdminUserUpdateInput, 'reason'> = {}
  const name = form.name.trim()
  const email = form.email.trim()
  const phone = form.phone ? phoneToE164(form.phone) : null
  const address = form.address.trim() || null
  if (name !== user.name) changes.name = name
  if (email !== user.email) changes.email = email
  if (phone !== (user.phone_number ? phoneToE164(user.phone_number) : null)) changes.phone_number = phone
  if (address !== (user.address ?? null)) changes.address = address
  if (form.role !== user.role) changes.role = form.role
  return changes
}

/**
 * Edição dos dados da conta pelo admin (075): nome, e-mail, telefone, endereço e papel.
 * Motivo obrigatório, gravado no histórico da conta. Trocar o papel pede confirmação.
 */
export default function EditAccountPanel({ user, onCancel, onDone }: Props) {
  const { colors, space, radius } = useMGTheme()
  const mutation = useUpdateAdminUser(user.id)
  const [form, setForm] = useState<Form>({
    name: user.name,
    email: user.email,
    phone: user.phone_number ? phoneDigits(user.phone_number) : '',
    address: user.address ?? '',
    role: user.role,
    reason: '',
  })
  const [submitted, setSubmitted] = useState(false)
  const [nothing, setNothing] = useState(false)
  const errors = submitted ? validate(form) : {}
  const roleChanged = form.role !== user.role

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    if (mutation.isError) mutation.reset()
    setNothing(false)
    setForm(current => ({ ...current, [key]: value }))
  }

  const save = (changes: Omit<AdminUserUpdateInput, 'reason'>) => mutation.mutate(
    { ...changes, reason: form.reason.trim() },
    { onSuccess: result => onDone(result.changed) },
  )

  const submit = () => {
    setSubmitted(true)
    if (Object.keys(validate(form)).length > 0) return
    const changes = diff(user, form)
    if (Object.keys(changes).length === 0) {
      setNothing(true)
      return
    }
    if (!changes.role) {
      save(changes)
      return
    }
    const effects = changes.role === 'customer'
      ? 'Ela deixa de aparecer na busca e perde o selo de verificado.'
      : 'Ela vai precisar completar o cadastro profissional e passar pela validação da equipe.'
    AppAlert.alert(
      'Trocar papel',
      `Trocar ${user.name} de ${ROLE_LABEL[user.role]} para ${ROLE_LABEL[changes.role]}? ${effects} A sessão aberta é encerrada.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Trocar papel', style: 'destructive', onPress: () => save(changes) },
      ],
    )
  }

  const pending = mutation.isPending
  return (
    <View
      testID="admin-user-edit-panel"
      style={[styles.panel, { gap: space[3], padding: space[4], borderRadius: radius.md, borderColor: colors.border.subtle, backgroundColor: colors.surface.default }]}
    >
      <View style={[styles.row, styles.center, { gap: space[2] }]}>
        <MGIcon name="pencil" size={18} color={colors.action.link} />
        <MGText variant="subheading" accessibilityRole="header">Editar dados da conta</MGText>
      </View>
      {mutation.isError ? (
        <AuthNotice tone="error" testID="admin-user-edit-error">{getErrorMessage(mutation.error)}</AuthNotice>
      ) : null}
      {nothing ? (
        <AuthNotice tone="info" testID="admin-user-edit-nothing">Nenhum dado foi alterado.</AuthNotice>
      ) : null}
      <MGTextField
        testID="admin-user-edit-name"
        label="Nome"
        required
        value={form.name}
        maxLength={NAME_MAX}
        autoComplete="off"
        editable={!pending}
        error={errors.name}
        onChangeText={value => set('name', value)}
      />
      <MGTextField
        testID="admin-user-edit-email"
        label="E-mail"
        required
        value={form.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        maxLength={254}
        editable={!pending}
        error={errors.email}
        helperText={errors.email ? undefined : 'A pessoa passa a entrar com este e-mail.'}
        onChangeText={value => set('email', value)}
      />
      <PhoneField
        testID="admin-user-edit-phone"
        required={form.role === 'customer'}
        value={form.phone}
        editable={!pending}
        error={errors.phone}
        onChange={digits => set('phone', digits)}
      />
      <MGTextField
        testID="admin-user-edit-address"
        label="Endereço"
        value={form.address}
        maxLength={ADDRESS_MAX}
        autoComplete="off"
        editable={!pending}
        error={errors.address}
        onChangeText={value => set('address', value)}
      />
      <View style={{ gap: space[1] }}>
        <MGText variant="label" nativeID="admin-user-edit-role-label">Papel</MGText>
        <View role="radiogroup" aria-labelledby="admin-user-edit-role-label" style={[styles.row, { gap: space[2] }]}>
          {(['customer', 'provider'] as const).map(role => (
            <View key={role} style={styles.choice}>
            <MGChip
              testID={`admin-user-edit-role-${role}`}
              label={ROLE_LABEL[role]}
              variant="choice"
              accessibilityRole="radio"
              selected={form.role === role}
              disabled={pending}
              fill
              onPress={() => set('role', role)}
            />
            </View>
          ))}
        </View>
        {roleChanged ? (
          <MGText testID="admin-user-edit-role-warning" variant="bodySmall" color="secondary">
            {form.role === 'customer'
              ? 'Ao virar tutor, o profissional sai da busca e perde o selo de verificado. Só é possível sem atendimentos em aberto.'
              : 'Ao virar profissional, o tutor precisa completar o cadastro e passar pela validação. Só é possível sem atendimentos em aberto.'}
          </MGText>
        ) : null}
      </View>
      <View style={{ gap: space[1] }}>
        <MGTextField
          testID="admin-user-edit-reason"
          label="Motivo"
          required
          placeholder="Ex.: pedido do próprio usuário pelo suporte."
          helperText={errors.reason ? undefined : 'Fica no histórico da conta.'}
          error={errors.reason}
          value={form.reason}
          maxLength={REASON_MAX}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          style={{ minHeight: 88, paddingTop: space[2] }}
          editable={!pending}
          onChangeText={value => set('reason', value)}
        />
        <MGText variant="caption" color="secondary" style={styles.counter}>{`${form.reason.length}/${REASON_MAX}`}</MGText>
      </View>
      <View style={[styles.actions, { gap: space[3] }]}>
        <MGButton testID="admin-user-edit-cancel" label="Cancelar" variant="tertiary" fullWidth={false} disabled={pending} onPress={onCancel} style={styles.action} />
        <MGButton testID="admin-user-edit-save" label="Salvar alterações" variant="primary" fullWidth={false} loading={pending} onPress={submit} style={styles.action} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1 },
  row: { flexDirection: 'row' },
  center: { alignItems: 'center' },
  choice: { flex: 1, minWidth: 0 },
  counter: { alignSelf: 'flex-end' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  action: { flexGrow: 1, flexBasis: 140 },
})
