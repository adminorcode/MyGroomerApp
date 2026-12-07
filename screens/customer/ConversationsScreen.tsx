import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native'
import { CompositeNavigationProp } from '@react-navigation/native'
import { StackNavigationProp } from '@react-navigation/stack'
import { MGAvatar, MGErrorState, MGScreen, MGText } from '../../design-system/components'
import MGArtwork from '../../design-system/components/MGArtwork'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { radius, space } from '../../design-system/tokens'
import { fonts } from '../../constants/theme'
import { useGetConversations } from '../../hooks/useConversations'
import { useAuthStore } from '../../store/authStore'
import { ConversationListItem } from '../../types/conversation.types'
import { MessagesStackParamList, RootParamList } from '../../navigation/types'

type ConversationsScreenNavigationProp = CompositeNavigationProp<
  StackNavigationProp<MessagesStackParamList, 'Conversations'>,
  StackNavigationProp<RootParamList>
>

type Props = {
  navigation: ConversationsScreenNavigationProp
}

function formatTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (isNaN(date.getTime())) return ''

  const now = new Date()
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()

  if (isSameDay) {
    return date.toLocaleTimeString('pt-BR', { hour: 'numeric', minute: '2-digit' })
  }
  return date.toLocaleDateString('pt-BR', { weekday: 'short', month: 'short', day: 'numeric' })
}

export default function ConversationsScreen({ navigation }: Props) {
  const { colors } = useMGTheme()
  const { user } = useAuthStore()
  const { data: conversations, isLoading, isError, refetch } = useGetConversations()
  const description = user?.role === 'provider' ? 'Converse com os tutores' : 'Converse com os profissionais'

  const renderConversation = ({ item, index }: { item: ConversationListItem, index: number }) => {
    const isCustomer = item.customer_id === user?.id
    const otherName = (isCustomer ? item.provider_name : item.customer_name) ?? 'Desconhecido'
    const otherProfile = isCustomer ? item.provider_profile : item.customer_profile
    const unread = item.unread_count > 0
    const last = index === (conversations?.length ?? 0) - 1

    // v1.1 (quadros T-Conversations e G-Conversations): linhas num só cartão, com divisor; não lida em 700 e contador.
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Conversa com ${otherName}`}
        onPress={() => navigation.navigate('Chat', { conversationId: item.id, otherName })}
        style={({ pressed }) => [
          styles.row,
          {
            backgroundColor: pressed ? colors.surface.canvas : colors.surface.default,
            borderColor: colors.border.subtle,
            borderTopLeftRadius: index === 0 ? radius.lg : 0,
            borderTopRightRadius: index === 0 ? radius.lg : 0,
            borderBottomLeftRadius: last ? radius.lg : 0,
            borderBottomRightRadius: last ? radius.lg : 0,
            borderTopWidth: index === 0 ? 1 : 0,
            borderBottomWidth: 1,
          },
        ]}
      >
        <MGAvatar name={otherName} uri={otherProfile} size={44} tone={isCustomer ? 'teal' : 'pink'} />

        <View style={styles.rowContent}>
          <View style={styles.rowHeader}>
            <MGText variant="title" numberOfLines={1} style={[styles.name, { fontFamily: unread ? fonts.extrabold : fonts.semibold, fontWeight: 'normal' }]}>
              {otherName}
            </MGText>
            <MGText variant="caption" color="secondary">
              {formatTime(item.last_message_at)}
            </MGText>
          </View>

          <View style={styles.previewContainer}>
            <MGText
              variant="bodySmall"
              color={unread ? 'primary' : 'secondary'}
              numberOfLines={1}
              style={[styles.preview, unread ? { fontFamily: fonts.bold, fontWeight: 'normal' } : null]}
            >
              {item.last_message ?? 'Nenhuma mensagem ainda'}
            </MGText>
            {unread && (
              <View
                accessibilityLabel={`${item.unread_count} ${item.unread_count === 1 ? 'mensagem não lida' : 'mensagens não lidas'}`}
                style={[styles.unread, { backgroundColor: colors.action.primary }]}
              >
                <MGText variant="caption" color="inverse" style={{ fontFamily: fonts.bold, fontWeight: 'normal' }}>
                  {item.unread_count}
                </MGText>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    )
  }

  return (
    <MGScreen brandBar>
      <View style={styles.headerSlot}>
        <MGText variant="heading" accessibilityRole="header">
          Mensagens
        </MGText>
        <MGText variant="bodySmall" color="secondary">
          {description}
        </MGText>
      </View>
      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator accessibilityLabel="Carregando conversas" size="large" color={colors.action.primary} />
        </View>
      ) : isError ? (
        <View style={styles.centered}>
          <MGErrorState message="Não foi possível carregar as conversas." onRetry={() => refetch()} />
        </View>
      ) : (
        <FlatList
          data={conversations}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={renderConversation}
          ListEmptyComponent={
            <View style={styles.centered}>
              <MGText variant="body" color="secondary" style={styles.message}>
                Nenhuma conversa ainda. Comece pelo agendamento.
              </MGText>
            </View>
          }
          ListFooterComponent={user?.role === 'provider' && (conversations?.length ?? 0) <= 3 ? <View style={{ flexDirection: 'row', justifyContent: 'center', paddingTop: space[10], paddingBottom: space[4] }}><MGArtwork name="puppy" width={112} /><MGArtwork name="cat" width={100} /></View> : null}
          keyExtractor={(item) => item.id}
        />
      )}
    </MGScreen>
  )
}

const styles = StyleSheet.create({
  headerSlot: {
    gap: space[0.5],
    paddingTop: space[4],
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingTop: space[3],
    paddingBottom: space[6],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderLeftWidth: 1,
    borderRightWidth: 1,
    minHeight: 72,
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
    gap: space[0.5],
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  name: {
    flex: 1,
  },
  previewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  preview: {
    flex: 1,
    minWidth: 0,
  },
  unread: {
    minWidth: 20,
    height: 20,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[1.5],
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[5],
    paddingVertical: space[6],
  },
  message: {
    textAlign: 'center',
  },
})
