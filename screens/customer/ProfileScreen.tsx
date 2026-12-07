import { Fragment, ReactNode } from 'react'
import { AppAlert } from '../../utils/alert'
import { Pressable, StyleSheet, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { ProfileStackParamList } from '../../navigation/types'
import { useAuthStore } from '../../store/authStore'
import { MGIcon, MGScreen, MGText } from '../../design-system/components'
import type { MGIconName } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { radius, space } from '../../design-system/tokens'
import { fonts } from '../../constants/theme'
import VerificationStatusCard from '../../components/provider/VerificationStatusCard'
import { useGetProviderEarnings } from '../../hooks/useProviders'
import { formatMoney } from '../../utils/formatMoney'

type ProfileScreenNavigationProps = StackNavigationProp<ProfileStackParamList, 'Profile'>

type Props = {
  navigation: ProfileScreenNavigationProps
}

type MenuItemProps = {
  label: string
  description?: string
  icon?: MGIconName
  /** Valor curto à direita, antes da seta (ex.: total recebido). */
  value?: string
  /** Rótulo acessível quando o valor muda o que a linha anuncia. */
  accessibilityLabel?: string
  testID?: string
  onPress: () => void
}

/** v1.1 (plano 056, quadro T-Profile): linha do menu com ícone em quadrado `surface.canvas`, texto e seta. */
function MenuItem({ label, description, icon, value, accessibilityLabel, testID, onPress }: MenuItemProps) {
  const { colors } = useMGTheme()

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, { backgroundColor: pressed ? colors.surface.canvas : 'transparent' }]}
    >
      <View style={[styles.menuIcon, { backgroundColor: colors.surface.canvas }]}>
        <MGIcon name={icon ?? 'grid'} size={18} color={colors.text.primary} />
      </View>
      <View style={styles.menuText}>
        <MGText variant="title">{label}</MGText>
        {description ? (
          <MGText variant="bodySmall" color="secondary">
            {description}
          </MGText>
        ) : null}
      </View>
      {value ? (
        <MGText variant="title" color="link" numberOfLines={1} style={styles.menuValue}>
          {value}
        </MGText>
      ) : null}
      <MGIcon name="chevron-right" size={20} color={colors.text.primary} />
    </Pressable>
  )
}

/**
 * D-NAV-02: Rendimentos saiu das abas do profissional. A linha abre a tela na pilha da Conta
 * e mostra o total recebido (mesma consulta da tela). Enquanto carrega ou se falhar, fica só o rótulo.
 */
function EarningsMenuItem({ onPress }: { onPress: () => void }) {
  const { data } = useGetProviderEarnings()
  const total = data ? formatMoney(data.totalEarned ?? 0) : undefined
  return (
    <MenuItem
      testID="profile-earnings-row"
      label="Rendimentos"
      description="Total recebido e repasses"
      icon="wallet"
      value={total}
      accessibilityLabel={total ? `Rendimentos, total recebido ${total}` : 'Rendimentos'}
      onPress={onPress}
    />
  )
}

/** Grupo de linhas em um cartão branco, com divisor entre elas. */
function MenuGroup({ children }: { children: ReactNode }) {
  const { colors } = useMGTheme()
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean)
  if (items.length === 0) return null
  return (
    <View style={[styles.group, { backgroundColor: colors.surface.default, borderColor: colors.border.subtle }]}>
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border.subtle }]} /> : null}
          {item}
        </Fragment>
      ))}
    </View>
  )
}

export default function ProfileScreen({ navigation }: Props) {
  const { colors } = useMGTheme()
  const { logout, user } = useAuthStore()

  const isProvider = user?.role === 'provider'
  const isCustomer = user?.role === 'customer'
  const initial = user?.name?.trim().charAt(0).toUpperCase() || '?'

  const handleLogout = () => {
    AppAlert.alert(
      'Sair',
      'Tem certeza de que quer sair?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sair', style: 'destructive', onPress: () => logout() },
      ],
    )
  }

  return (
    <MGScreen brandBar scrollable contentStyle={{ paddingBottom: space[5] }}>
      <View style={styles.header}>
        <MGText variant="heading" accessibilityRole="header">
          Perfil
        </MGText>
        <MGText variant="bodySmall" color="secondary">
          Gerencie sua conta
        </MGText>
      </View>

      {/* Avatar 72 em `surface.band`, inicial em `action.link`; nome, e-mail e papel ao lado. */}
      <View style={styles.profileSection}>
        <View
          accessibilityLabel={user?.name ?? 'Usuário'}
          style={[styles.avatar, { backgroundColor: colors.surface.band, borderColor: colors.border.subtle }]}
        >
          <MGText variant="heading" color="link" style={{ fontFamily: fonts.display }}>{initial}</MGText>
        </View>
        <View style={styles.identity}>
          <MGText variant="subheading" numberOfLines={2}>
            {user?.name ?? 'Usuário desconhecido'}
          </MGText>
          <MGText variant="bodySmall" color="secondary" numberOfLines={1}>
            {user?.email}
          </MGText>
          {user?.role && (
            <View style={[styles.rolePill, { backgroundColor: colors.state.disabledSurface }]}>
              <MGText variant="caption" style={{ fontFamily: fonts.semibold, fontWeight: 'normal' }}>
                {user.role === 'provider' ? 'Profissional' : user.role === 'customer' ? 'Tutor' : 'Administrador'}
              </MGText>
            </View>
          )}
        </View>
      </View>

      {/* Plano 058: situação do cadastro do profissional. O cartão busca os dados e some fora do papel. */}
      {isProvider ? (
        <View style={styles.verification}>
          <VerificationStatusCard />
        </View>
      ) : null}

      <MenuGroup>
        {isProvider ? <EarningsMenuItem onPress={() => navigation.navigate('Earnings')} /> : null}
        {isProvider ? (
          <MenuItem
            label="Perfil público"
            description="Veja e edite o que o tutor encontra na busca"
            icon="id-card"
            onPress={() => navigation.navigate('PublicProfile')}
          />
        ) : null}
        {isCustomer ? (
          <MenuItem
            label="Meus pets"
            description="Cadastre e reutilize os pets nos agendamentos"
            icon="paw-print"
            onPress={() => navigation.navigate('Pets')}
          />
        ) : null}
        {isCustomer ? (
          <MenuItem
            label="Endereços"
            description="Casa, trabalho e outros locais de atendimento"
            icon="map-pin"
            onPress={() => navigation.navigate('Addresses')}
          />
        ) : null}
      </MenuGroup>

      {__DEV__ ? (
        <MenuGroup>
          <MenuItem
            label="Design System"
            description="Showcase de componentes (somente desenvolvimento)"
            icon="grid"
            onPress={() => navigation.navigate('DesignSystemShowcase')}
          />
        </MenuGroup>
      ) : null}

      <View style={styles.spacer} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sair"
        onPress={handleLogout}
        style={({ pressed }) => [
          styles.logoutButton,
          { backgroundColor: pressed ? colors.surface.band : 'transparent' },
        ]}
      >
        <MGIcon name="log-out" size={20} color={colors.action.link} />
        <MGText variant="title" color="link" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}>
          Sair
        </MGText>
      </Pressable>
    </MGScreen>
  )
}

const styles = StyleSheet.create({
  header: {
    marginTop: space[5],
    gap: space[1],
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: space[6],
    marginBottom: space[5],
    gap: space[4],
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: {
    flex: 1,
    minWidth: 0,
    gap: space[0.5],
    alignItems: 'flex-start',
  },
  rolePill: {
    marginTop: space[1],
    paddingHorizontal: space[2],
    paddingVertical: space[0.5],
    borderRadius: radius.sm,
  },
  verification: {
    marginBottom: space[3],
  },
  group: {
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: space[3],
  },
  divider: {
    height: 1,
    marginHorizontal: space[4],
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    minHeight: 64,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: {
    flex: 1,
    minWidth: 0,
    gap: space[0.5],
  },
  menuValue: {
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  spacer: {
    flex: 1,
    minHeight: space[4],
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: space[2],
    borderRadius: radius.md,
    minHeight: 48,
    paddingHorizontal: space[4],
    marginBottom: space[5],
  },
})
