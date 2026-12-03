import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StackNavigationProp } from '@react-navigation/stack'
import { RouteProp } from '@react-navigation/core'
import { useSocket } from '../../context/SocketContext'
import { useAuthStore } from '../../store/authStore'
import { useUnreadStore } from '../../store/unreadStore'
import { layout } from '../../constants/theme'
import { useGetConversationMessages, useGetConversations, useMarkConversationRead } from '../../hooks/useConversations'
import { Message } from '../../types/conversation.types'
import { RootParamList } from '../../navigation/types'
import ChatHeader from '../../components/chat/ChatHeader'
import ChatInputBar from '../../components/chat/ChatInputBar'
import MessageBubble from '../../components/chat/MessageBubble'
import ChatDateSeparator, { formatDateLabel } from '../../components/chat/ChatDateSeparator'
import { MGEmptyState, MGErrorState, MGScreen, MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { useAuthenticatedChrome } from '../../navigation/authenticatedChrome'
import { space } from '../../design-system/tokens'

type ChatScreenNavigationProp = StackNavigationProp<RootParamList, 'Chat'>
type ChatScreenRouteProp = RouteProp<RootParamList, 'Chat'>

type Props = {
  navigation: ChatScreenNavigationProp
  route: ChatScreenRouteProp
}

type ListItem =
  | { type: 'date'; id: string; label: string }
  | { type: 'message'; id: string; message: Message }

function buildListItems(messages: Message[]): ListItem[] {
  const items: ListItem[] = []
  let lastDate = ''
  const oldestFirst = [...messages].reverse()

  for (const message of oldestFirst) {
    const dateKey = new Date(message.created_at).toDateString()
    if (dateKey !== lastDate) {
      lastDate = dateKey
      items.push({ type: 'date', id: `date-${dateKey}`, label: formatDateLabel(message.created_at) })
    }
    items.push({ type: 'message', id: message.id, message })
  }

  return items.reverse()
}

function messageIds(items: ListItem[]) {
  return items.flatMap(item => item.type === 'message' ? [item.message.id] : [])
}

function resolveEnteringId(
  seenRef: { current: { conversationId: string, ids: Set<string> } | null },
  conversationId: string,
  items: ListItem[],
) {
  const seen = seenRef.current
  if (!seen || seen.conversationId !== conversationId) return null
  const newest = items.find(item => item.type === 'message')
  if (!newest || newest.type !== 'message') return null
  return seen.ids.has(newest.message.id) ? null : newest.message.id
}

const ChatScreen = ({ navigation, route }: Props) => {
  const { colors } = useMGTheme()
  const chrome = useAuthenticatedChrome()
  const { socket, isConnected } = useSocket()
  const currentUserId = useAuthStore((state) => state.user?.id)
  // R8: a bolha própria segue o papel autenticado (tutor rosa, profissional teal).
  const currentRole = useAuthStore((state) => state.user?.role) === 'provider' ? 'provider' : 'customer'
  const { otherName, conversationId, context } = route.params
  
  const { data: conversationMessages, isLoading, isError, hasNextPage, fetchNextPage, refetch } = useGetConversationMessages(conversationId)
  const [draft, setDraft] = useState('')
  const conversationClient = useGetConversations()
  
  const { mutate: markRead } = useMarkConversationRead()

  const historyMessages = conversationMessages ?? [] // server message history

  const [liveMessages, setLiveMessages] = useState<Message[]>([]) // socket messages

  useEffect(() => { setLiveMessages([]); setDraft('') }, [conversationId])

  useFocusEffect(
    useCallback(() => {
      const { setActiveConversationId, setHasUnreadMessages } = useUnreadStore.getState()
      setActiveConversationId(conversationId)
      setHasUnreadMessages(false)
      markRead(conversationId)
      return () => setActiveConversationId(null)
    }, [conversationId])
  )

  const messages = useMemo(()=>{
    const combined = [...liveMessages, ...historyMessages]
    const seen = new Set<string>()
    return combined.filter((m)=>{
      if(seen.has(m.id)) return false
      seen.add(m.id)
      return true
    })
  }, [liveMessages, historyMessages])

  useEffect(() => {
    if (!socket || !conversationId) return

    socket.emit('join_conversation', {conversation_id:conversationId})

    const handleNewMessage = (message: Message) => {
      if (message.conversation_id !== conversationId) return
      setLiveMessages((prev) => [message, ...prev])
    }

    socket.on('new_message', handleNewMessage)
    return () => {
      socket.off('new_message', handleNewMessage)
    }
  }, [socket, conversationId])

  const handleSend = () => {
    const content = draft.trim()
    if (!content || !socket || !isConnected) return

    socket.emit('send_message', { conversation_id: conversationId, content })
    // refetch conversation this message was sent in.
    conversationClient.refetch()
    setDraft('')
  }

  const listItems = useMemo(()=> buildListItems(messages), [messages])
  const seenRef = useRef<{ conversationId: string, ids: Set<string> } | null>(null)
  const enteringId = resolveEnteringId(seenRef, conversationId, listItems)

  useEffect(() => {
    if (isLoading) return
    const ids = messageIds(listItems)
    if (!seenRef.current || seenRef.current.conversationId !== conversationId) {
      seenRef.current = { conversationId, ids: new Set(ids) }
      return
    }
    for (const id of ids) seenRef.current.ids.add(id)
  }, [conversationId, isLoading, listItems])

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'date') {
      return <ChatDateSeparator label={item.label} />
    }
    const isOwn = item.message.sender_id === currentUserId
    return (
      <MessageBubble
        content={item.message.content}
        timestamp={item.message.created_at}
        isOwn={isOwn}
        ownRole={currentRole}
        isSeen={item.message.is_seen}
        isEdited={item.message.is_edited}
        entering={item.message.id === enteringId}
      />
    )
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface.canvas }]} edges={chrome ? ['bottom'] : ['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? space[2] : 0}
      >
        {/* v1.1 (quadro T-Chat): barra branca de ponta a ponta com voltar, avatar, nome e contexto; sem o título "Conversa" repetido. */}
        <ChatHeader
          name={otherName ?? 'Conversa'}
          status={context ?? (currentRole === 'provider' ? 'Tutor' : 'Profissional')}
          avatarTone={currentRole === 'provider' ? 'pink' : 'teal'}
          onBack={() => navigation.goBack()}
        />
        <MGScreen
          safeArea={false}
          contentStyle={styles.screenBody}
          footer={(
            <View style={styles.inputStack}>
              {!isConnected ? <MGText variant="bodySmall" color="secondary">Conectando ao chat...</MGText> : null}
              <ChatInputBar value={draft} onChangeText={setDraft} onSend={handleSend} disabled={!isConnected} />
            </View>
          )}
        >
          {isLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator accessibilityLabel="Carregando conversa" size="large" color={colors.action.primary} />
              <MGText>Carregando conversa</MGText>
            </View>
          ) : isError ? (
            <View style={styles.centered}>
              <MGErrorState message="Não foi possível carregar esta conversa." onRetry={() => refetch()} />
            </View>
          ) : (
            <FlatList
              inverted
              data={listItems}
              onEndReached={() => { if (hasNextPage) fetchNextPage() }}
              onEndReachedThreshold={0.5}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyExtractor={(item) => item.type === 'date' ? item.id : item.message.id}
              renderItem={renderItem}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyFlip}>
                  <MGEmptyState
                    title="Nenhuma mensagem ainda"
                    description="Diga olá!"
                  />
                </View>
              }
            />
          )}
        </MGScreen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
  },
  flex: {
    flex: 1,
  },
  screenBody: {
    paddingTop: 0,
    gap: space[2],
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: layout.screenPadding - space[1],
    paddingVertical: space[3],
  },
  inputStack: {
    gap: space[1],
  },
  emptyFlip: {
    transform: [{ scaleY: -1 }],
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[5],
    gap: space[2],
  },
})

export default ChatScreen
