import { Pressable, StyleSheet, View } from 'react-native';
import type { ConnState } from '../connection';
import { radius, space, TARGET, useTheme } from '../theme';
import { describe } from './StatusHeader';
import { Text } from './Text';

interface Props {
  state: ConnState;
  addr: string;
  onReconnect: () => void;
  onRescan: () => void;
}

/**
 * Shown over the controls (below the header) when there is no connection, so nothing gets pushed
 * down. The header stays visible, so Settings and "Forget this computer" remain reachable.
 * Allows tapping Reconnect even while a retry is in flight (forces a fresh socket if hung).
 */
export function ConnectionDialog({ state, addr, onReconnect, onRescan }: Props) {
  const c = useTheme();
  if (state.phase === 'connected') return null;
  const retrying = state.phase === 'connecting';
  // Give the very first connect (e.g. cold launch or unlock wake) a quiet pass without flashing an error card.
  if (retrying && state.attempt === 0 && !state.needsRescan) return null;

  const d = describe(state);
  const paused = d.kind === 'paused';
  const revoked = state.reason === 'revoked';
  const title = retrying ? 'Reconnecting…' : paused ? 'Paused on your computer' : d.word;
  const hint = retrying
    ? 'Trying to reach your computer on Wi-Fi.'
    : paused
      ? 'Resume it from the menu bar on your computer to continue.'
      : (d.hint ?? '');

  return (
    <View style={[s.scrim, { backgroundColor: c.scrim }]} accessibilityLiveRegion="polite">
      <View style={[s.card, { backgroundColor: c.panel, borderColor: c.rim }]}>
        <Text style={[s.title, { color: c.text }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[s.body, { color: c.textMuted }]}>{hint}</Text>
        <Text style={[s.addr, { color: c.textMuted, backgroundColor: c.ground, borderColor: c.hairline }]}>{addr}</Text>
        {state.reason === 'paused' ? null : state.needsRescan ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={onRescan}
              style={({ pressed }) => [s.button, { backgroundColor: pressed ? c.accentPressed : c.accent }]}
            >
              <Text style={[s.buttonText, { color: c.onAccent }]}>Scan QR again</Text>
            </Pressable>
            {revoked ? null : (
              <Pressable
                accessibilityRole="button"
                onPress={onReconnect}
                style={({ pressed }) => [
                  s.secondary,
                  { backgroundColor: pressed ? c.surfacePressed : c.surface, borderColor: c.rim },
                ]}
              >
                <Text style={[s.secondaryText, { color: c.text }]}>{retrying ? 'Retry now' : 'Try again'}</Text>
              </Pressable>
            )}
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={onReconnect}
            style={({ pressed }) => [s.button, { backgroundColor: pressed ? c.accentPressed : c.accent }]}
          >
            <Text style={[s.buttonText, { color: c.onAccent }]}>{retrying ? 'Retry now' : 'Reconnect'}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: space.l },
  card: { width: '100%', maxWidth: 360, borderRadius: radius.l, padding: space.l, borderWidth: 1, gap: space.s },
  title: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 14, lineHeight: 20 },
  addr: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 2,
    overflow: 'hidden',
  },
  button: { minHeight: TARGET, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', marginTop: space.s },
  buttonText: { fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },
  secondary: { minHeight: TARGET, borderRadius: radius.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 14, fontWeight: '500' },
});
