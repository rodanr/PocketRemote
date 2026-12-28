import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { Message } from '../protocol';
import { font, radius, space, useTheme } from '../theme';
import { tick } from './haptics';

interface Props {
  send: (m: Message) => boolean | void;
  /** Called when the field gains or loses focus so the screen can collapse the controls. */
  onTyping: (typing: boolean) => void;
}

/**
 * Pill field + Backspace, Enter, and Live/Send. In normal mode nothing is sent until you press
 * Send (Enter alone never sends). "Live" mode types every keystroke on your computer as you go.
 */
export function KeyboardBar({ send, onTyping }: Props) {
  const c = useTheme();
  const [text, setText] = useState('');
  const [live, setLive] = useState(false);
  const [focused, setFocused] = useState(false);
  const prev = useRef('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      input.current?.blur();
      onTyping(false);
    });
    return () => sub.remove();
  }, [onTyping]);

  const change = (next: string) => {
    if (live) {
      const before = prev.current;
      let i = 0;
      while (i < before.length && i < next.length && before[i] === next[i]) i++;
      // Cap rapid backspace bursts so editing/pasting in Live mode cannot trip the host's rate limit.
      for (let d = 0; d < Math.min(before.length - i, 20); d++) send({ type: 'key', key: 'backspace' });
      const added = next.slice(i);
      if (added) send({ type: 'text', value: added, submit: false });
      prev.current = next;
    }
    setText(next);
  };

  const toggleLive = () => {
    tick();
    prev.current = '';
    setText('');
    setLive((v) => !v);
  };

  const submit = () => {
    if (live) {
      send({ type: 'key', key: 'enter' });
      return;
    }
    if (!text) return;
    tick();
    const ok = send({ type: 'text', value: text, submit: true });
    if (ok === false) return; // keep typed text if the session is currently down
    setText('');
    Keyboard.dismiss();
  };

  const hasText = !live && text.length > 0;
  return (
    <View style={s.bar}>
      <View style={s.fieldWrap}>
        <TextInput
          ref={input}
          accessibilityLabel={live ? 'Live typing field' : 'Text to send'}
          style={[
            s.field,
            { backgroundColor: c.surface, borderColor: live || focused ? c.accent : c.rim, color: c.text },
            focused && s.fieldOpen,
          ]}
          multiline
          submitBehavior="submit"
          cursorColor={c.accent}
          selectionColor={c.accentSoft}
          value={text}
          onChangeText={change}
          onFocus={() => {
            setFocused(true);
            onTyping(true);
          }}
          onBlur={() => {
            setFocused(false);
            onTyping(false);
          }}
          onSubmitEditing={live ? submit : undefined}
          placeholder={live ? 'Live: typing on your computer' : 'Type to send'}
          placeholderTextColor={c.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType={live ? 'send' : 'default'}
          maxLength={500}
        />
        {focused ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Hide keyboard" onPress={() => Keyboard.dismiss()} hitSlop={6} style={s.hide}>
            <View style={[s.hideDot, { backgroundColor: c.surfacePressed, borderColor: c.rimStrong }]}>
              <MaterialCommunityIcons name="keyboard-close-outline" size={18} color={c.text} />
            </View>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Backspace"
        onPress={() => {
          tick();
          send({ type: 'key', key: 'backspace' });
        }}
        style={({ pressed }) => [s.round, { backgroundColor: pressed ? c.surfacePressed : c.surface, borderColor: c.rim }]}
      >
        <MaterialCommunityIcons name="backspace-outline" size={21} color={c.text} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Enter"
        onPress={() => {
          tick();
          send({ type: 'key', key: 'enter' });
        }}
        style={({ pressed }) => [s.round, { backgroundColor: pressed ? c.surfacePressed : c.surface, borderColor: c.rim }]}
      >
        <MaterialCommunityIcons name="keyboard-return" size={21} color={c.text} />
      </Pressable>
      {hasText ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send text"
          onPress={submit}
          style={({ pressed }) => [
            s.round,
            { backgroundColor: pressed ? c.accentPressed : c.accent, borderColor: c.accentBorder },
          ]}
        >
          <MaterialCommunityIcons name="send" size={20} color={c.onAccent} />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: live }}
          accessibilityLabel="Live typing"
          onPress={toggleLive}
          style={({ pressed }) => [
            s.round,
            {
              backgroundColor: live ? c.accentSoft : pressed ? c.surfacePressed : c.surface,
              borderColor: live ? c.accent : c.rim,
            },
          ]}
        >
          <MaterialCommunityIcons name="lightning-bolt" size={21} color={live ? c.accent : c.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

const H = 48;
const s = StyleSheet.create({
  bar: { flexDirection: 'row', gap: space.s, alignItems: 'flex-start' },
  fieldWrap: { flex: 1 },
  field: {
    height: H,
    borderRadius: radius.m,
    paddingLeft: space.m,
    paddingRight: space.m,
    paddingVertical: 12,
    borderWidth: 1,
    textAlignVertical: 'center',
    fontSize: 15,
    fontFamily: font.regular,
  },
  fieldOpen: { height: 104, paddingRight: 52, textAlignVertical: 'top' },
  hide: { position: 'absolute', right: 8, top: 8, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  hideDot: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  round: { width: H, height: H, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
