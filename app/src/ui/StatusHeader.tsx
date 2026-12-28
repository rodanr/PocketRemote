import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ConnState, Reason } from '../connection';
import { radius, space, TARGET, useTheme } from '../theme';
import { Text } from './Text';

/** Words for every state: status is never conveyed by colour alone. */
export function describe(state: ConnState): { word: string; kind: 'ok' | 'busy' | 'paused' | 'down'; hint?: string } {
  if (state.phase === 'connected') {
    return state.status?.paused ? { word: 'Paused', kind: 'paused', hint: 'The computer paused the remote' } : { word: 'Connected', kind: 'ok' };
  }
  if (state.phase === 'connecting') return { word: 'Connecting…', kind: 'busy' };
  const why: Record<Reason, { word: string; kind: 'paused' | 'down'; hint: string }> = {
    unreachable: {
      word: "Can't reach your computer",
      kind: 'down',
      hint: 'Check that both devices are on the same Wi-Fi. If your computer’s IP changed, scan the QR code again.',
    },
    lost: { word: 'Connection lost', kind: 'down', hint: 'Trying to reconnect…' },
    rejected: { word: 'Not paired with this computer', kind: 'down', hint: 'Its keys changed or this phone was removed. Scan the code again.' },
    paused: { word: 'Paused', kind: 'paused', hint: 'Resume it from your computer' },
    rate_limited: { word: 'Slow down', kind: 'down', hint: 'Too many commands at once' },
    revoked: { word: 'Phone removed', kind: 'down', hint: 'Scan the QR code on your computer to pair again.' },
    replaced: { word: 'Another device took over', kind: 'down', hint: 'Tap Reconnect to take control back.' },
    idle: { word: 'Disconnected (idle)', kind: 'down', hint: 'Tap Reconnect to continue.' },
  };
  return why[state.reason ?? 'lost'] ?? { word: 'Disconnected', kind: 'down' };
}

/** Shape plus words: solid dot = connected, hollow ring = connecting, ring with bars = paused, struck ring = down. */
function Cue({ kind }: { kind: 'ok' | 'busy' | 'paused' | 'down' }) {
  const c = useTheme();
  if (kind === 'ok') return <View style={[cue.dot, { backgroundColor: c.ok }]} />;
  if (kind === 'busy') return <View style={[cue.ring, { borderColor: c.accent, borderStyle: 'dashed' }]} />;
  if (kind === 'paused') {
    return (
      <View style={[cue.ring, { borderColor: c.danger, flexDirection: 'row', gap: 2 }]}>
        <View style={[cue.bar, { backgroundColor: c.danger }]} />
        <View style={[cue.bar, { backgroundColor: c.danger }]} />
      </View>
    );
  }
  return (
    <View style={[cue.ring, { borderColor: c.danger }]}>
      <View style={[cue.strike, { backgroundColor: c.danger }]} />
    </View>
  );
}

interface Props {
  state: ConnState;
  hostName: string;
  profile: string;
  /** Show the profile chip only when there is more than one to choose from. */
  showProfile: boolean;
  /** Show a subtle indigo badge dot on the Settings button when an app update is available. */
  hasUpdate?: boolean;
  onReconnect: () => void;
  onSettings: () => void;
}

export function StatusHeader({ state, hostName, profile, showProfile, hasUpdate, onReconnect, onSettings }: Props) {
  const c = useTheme();
  const d = describe(state);
  const connected = state.phase === 'connected';
  const pillBg = d.kind === 'ok' ? c.okSoft : d.kind === 'busy' ? c.accentSoft : c.dangerSoft;
  const pillText = d.kind === 'ok' ? c.ok : d.kind === 'busy' ? c.accent : c.danger;

  return (
    <View style={s.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${d.word}. ${hostName}.${connected ? '' : ' Tap to reconnect.'}`}
        disabled={connected}
        onPress={connected ? undefined : onReconnect}
        style={s.status}
      >
        <View style={s.titleCol}>
          <Text style={[s.host, { color: c.text }]} numberOfLines={1}>
            {hostName}
          </Text>
          <View style={[s.pill, { backgroundColor: pillBg }]}>
            <Cue kind={d.kind} />
            <Text style={[s.pillText, { color: pillText }]} numberOfLines={1}>
              {d.word}
            </Text>
          </View>
        </View>
      </Pressable>
      {showProfile ? (
        <View style={[s.chip, { backgroundColor: c.surface, borderColor: c.rim }]} accessibilityLabel={`Player profile ${profile}`}>
          <Text style={[s.chipText, { color: c.text }]}>{profile}</Text>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hasUpdate ? 'Settings, update available' : 'Settings'}
        onPress={onSettings}
        style={({ pressed }) => [
          s.icon,
          { backgroundColor: pressed ? c.surfacePressed : c.surface, borderColor: c.rim },
        ]}
      >
        <MaterialCommunityIcons name="cog-outline" size={22} color={c.text} />
        {hasUpdate ? <View style={[s.badge, { backgroundColor: c.accent, borderColor: c.ground }]} /> : null}
      </Pressable>
    </View>
  );
}

const cue = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4 },
  ring: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 1.5, height: 5 },
  strike: { width: 8, height: 1.5, transform: [{ rotate: '-45deg' }] },
});

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 54 },
  status: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: TARGET },
  titleCol: { flexShrink: 1, alignItems: 'flex-start', gap: 3 },
  host: { fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  pillText: { fontSize: 12, fontWeight: '600', letterSpacing: 0.1 },
  chip: { minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '500', textTransform: 'capitalize' },
  icon: { width: TARGET, height: TARGET, borderRadius: radius.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 8, right: 8, width: 9, height: 9, borderRadius: 4.5, borderWidth: 1.5 },
});
