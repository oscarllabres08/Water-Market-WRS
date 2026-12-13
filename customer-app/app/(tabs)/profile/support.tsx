import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type KeyboardEvent,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '../../../lib/supabase';
import { uniqueRealtimeChannelName } from '../../../lib/supabaseRealtime';
import { useAuth } from '../../../providers/AuthProvider';
import { Screen } from '../../../ui/components/Screen';
import { Text } from '../../../ui/components/Text';
import { theme } from '../../../ui/theme';

type Message = {
  id: string;
  sender: 'customer' | 'admin' | 'system';
  body: string;
  created_at: string;
};

type Faq = { id: string; question: string; answer: string };

function clock(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function keyboardOverlap(event: KeyboardEvent) {
  const height = Dimensions.get('window').height;
  return Math.max(0, height - event.endCoordinates.screenY);
}

export default function SupportChatScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [keyboardLift, setKeyboardLift] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const scroller = useRef<ScrollView>(null);
  const threadRef = useRef<string | null>(null);

  const loadThread = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('support_threads')
      .select('id,customer_unread')
      .eq('customer_id', user.id)
      .maybeSingle();
    if (error) {
      setErr(/support_threads|schema cache|does not exist/i.test(error.message) ? 'Chat is not available yet. Try again later.' : error.message);
      setLoading(false);
      return;
    }
    const row = data as { id: string; customer_unread: number } | null;
    setThreadId(row?.id ?? null);
    threadRef.current = row?.id ?? null;
    if (!row) {
      setMessages([]);
      setLoading(false);
      return;
    }
    const messagesRes = await supabase
      .from('support_messages')
      .select('id,sender,body,created_at')
      .eq('thread_id', row.id)
      .order('created_at', { ascending: true });
    if (messagesRes.error) setErr(messagesRes.error.message);
    else setMessages((messagesRes.data ?? []) as Message[]);
    if (row.customer_unread > 0) {
      await supabase.from('support_threads').update({ customer_unread: 0 }).eq('id', row.id);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadThread();
    void supabase
      .from('support_faqs')
      .select('id,question,answer')
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => setFaqs((data ?? []) as Faq[]));
  }, [loadThread]);

  useEffect(() => {
    if (!threadId) return;
    const channel = supabase
      .channel(uniqueRealtimeChannelName(`support-${threadId}`))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `thread_id=eq.${threadId}` },
        (payload) => {
          const row = payload.new as Message;
          setMessages((current) => (current.some((item) => item.id === row.id) ? current : [...current, row]));
          if (row.sender === 'admin' || row.sender === 'system') {
            void supabase.from('support_threads').update({ customer_unread: 0 }).eq('id', threadId);
          }
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [threadId]);

  useEffect(() => {
    scroller.current?.scrollToEnd({ animated: true });
  }, [messages.length, keyboardLift]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) => setKeyboardLift(keyboardOverlap(event)));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  function confirmDelete() {
    if (!threadId || sending) return;
    Alert.alert('Delete conversation', 'The messages will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeConversation() },
    ]);
  }

  async function removeConversation() {
    setSending(true);
    setErr(null);
    const { error } = await supabase.rpc('support_app_delete');
    setSending(false);
    if (error) {
      setErr(
        /support_|schema cache|does not exist/i.test(error.message)
          ? 'Delete is not available yet. Try again later.'
          : error.message
      );
      return;
    }
    threadRef.current = null;
    setThreadId(null);
    setMessages([]);
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending || !user) return;
    setSending(true);
    setErr(null);
    const { data, error } = await supabase.rpc('support_app_send', { p_body: body });
    if (error) {
      setSending(false);
      setErr(/support_app_send|schema cache|does not exist/i.test(error.message) ? 'Chat is not available yet. Try again later.' : error.message);
      return;
    }
    const sent = data as Message & { thread_id: string };
    setDraft('');
    const thread = sent.thread_id || threadRef.current;
    if (thread && !threadRef.current) {
      threadRef.current = thread;
      setThreadId(thread);
    }
    if (thread) {
      const fresh = await supabase
        .from('support_messages')
        .select('id,sender,body,created_at')
        .eq('thread_id', thread)
        .order('created_at', { ascending: true });
      if (!fresh.error) setMessages((fresh.data ?? []) as Message[]);
      else setMessages((current) => (current.some((item) => item.id === sent.id) ? current : [...current, sent]));
    }
    setSending(false);
  }

  const bottomPad = keyboardLift > 0 ? 8 : Math.max(insets.bottom, 12);

  return (
    <Screen style={{ padding: 0 }} safeAreaEdges={['left', 'right']}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityLabel="Conversation menu"
              hitSlop={10}
              onPress={() => setMenuOpen((open) => !open)}
              style={{ paddingHorizontal: 8, paddingVertical: 6 }}
            >
              <Ionicons name="ellipsis-vertical" size={20} color={theme.colors.primaryDark} />
            </Pressable>
          ),
        }}
      />
      <View style={{ flex: 1, marginBottom: keyboardLift }}>
        <ScrollView
          ref={scroller}
          contentContainerStyle={{ padding: 12, paddingBottom: 8, gap: 6, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
        >
          {messages.length === 0 ? (
            <View style={intro}>
              <Text variant="h2">Chat with the station</Text>
              <Text variant="muted">Ask about an order, a delivery, or anything else. Replies appear here.</Text>
            </View>
          ) : null}

          {messages.length === 0 && faqs.length > 0 ? (
            <View style={{ gap: 8 }}>
              {faqs.map((faq) => {
                const open = openFaq === faq.id;
                return (
                  <Pressable key={faq.id} onPress={() => setOpenFaq(open ? null : faq.id)} style={faqCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text weight="semibold" style={{ flex: 1 }}>
                        {faq.question}
                      </Text>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.primary} />
                    </View>
                    {open ? (
                      <Text variant="muted" style={{ marginTop: 8 }}>
                        {faq.answer}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {loading ? <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 24 }} /> : null}

          {messages.map((message) => {
            const mine = message.sender === 'customer';
            return (
              <View key={message.id} style={[bubble, mine ? bubbleMine : bubbleTheirs]}>
                {message.sender === 'system' ? (
                  <Text variant="caption" style={{ color: theme.colors.primary, marginBottom: 4 }}>
                    WaterMarket
                  </Text>
                ) : null}
                <Text style={{ color: mine ? '#fff' : theme.colors.text, fontSize: 14, lineHeight: 18 }}>{message.body}</Text>
                <Text variant="caption" style={{ color: mine ? 'rgba(255,255,255,0.75)' : theme.colors.subtle, marginTop: 4 }}>
                  {clock(message.created_at)}
                </Text>
              </View>
            );
          })}
          {err ? (
            <Text variant="caption" style={{ color: theme.colors.danger }}>
              {err}
            </Text>
          ) : null}
        </ScrollView>

        <View style={[composer, { paddingBottom: bottomPad }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message"
            placeholderTextColor={theme.colors.subtle}
            multiline
            maxLength={2000}
            style={input}
            onFocus={() => scroller.current?.scrollToEnd({ animated: true })}
          />
          <Pressable
            accessibilityLabel="Send message"
            disabled={sending || !draft.trim()}
            onPress={() => void send()}
            style={[sendBtn, !draft.trim() ? { opacity: 0.45 } : null]}
          >
            {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={18} color="#fff" />}
          </Pressable>
        </View>
        {menuOpen ? (
          <View style={menuLayer}>
            <Pressable style={{ flex: 1 }} onPress={() => setMenuOpen(false)} />
            <View style={menuCard}>
              <Pressable
                disabled={!threadId || sending}
                onPress={() => {
                  setMenuOpen(false);
                  confirmDelete();
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: threadId ? 1 : 0.4 }}
              >
                <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
                <Text weight="bold" style={{ color: theme.colors.danger }}>
                  Delete conversation
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const intro = {
  backgroundColor: theme.colors.card,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: theme.colors.border,
  padding: 10,
  gap: 2,
} as const;

const faqCard = {
  backgroundColor: theme.colors.card,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: theme.colors.border,
  padding: 14,
} as const;

const bubble = {
  maxWidth: '88%' as const,
  borderRadius: 14,
  paddingHorizontal: 10,
  paddingVertical: 7,
};

const bubbleMine = {
  alignSelf: 'flex-end' as const,
  backgroundColor: theme.colors.primary,
  borderBottomRightRadius: 6,
};

const bubbleTheirs = {
  alignSelf: 'flex-start' as const,
  backgroundColor: theme.colors.card,
  borderWidth: 1,
  borderColor: theme.colors.border,
  borderBottomLeftRadius: 6,
};

const composer = {
  flexDirection: 'row' as const,
  alignItems: 'flex-end' as const,
  gap: 8,
  paddingHorizontal: 12,
  paddingTop: 8,
  paddingBottom: 12,
  borderTopWidth: 1,
  borderTopColor: theme.colors.border,
  backgroundColor: theme.colors.card,
};

const input = {
  flex: 1,
  minHeight: 44,
  maxHeight: 120,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: theme.colors.border,
  backgroundColor: theme.colors.inputBg,
  paddingHorizontal: 12,
  paddingVertical: 10,
  color: theme.colors.text,
  fontSize: 15,
};

const sendBtn = {
  width: 44,
  height: 44,
  borderRadius: 14,
  backgroundColor: theme.colors.primary,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};

const menuLayer = {
  position: 'absolute' as const,
  top: 0,
  right: 0,
  left: 0,
  bottom: 0,
};

const menuCard = {
  position: 'absolute' as const,
  top: 6,
  right: 10,
  paddingVertical: 12,
  paddingHorizontal: 14,
  borderRadius: 14,
  backgroundColor: theme.colors.card,
  borderWidth: 1,
  borderColor: theme.colors.border,
  ...theme.shadow.card,
};
