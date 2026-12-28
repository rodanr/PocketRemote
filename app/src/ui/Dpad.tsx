import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { KeyName, Message } from '../protocol';
import { useTheme } from '../theme';
import { tick } from './haptics';
import { Text } from './Text';

const SIZE = 160;
const OK = 64;
const GROOVE = 76;

function Arrow({
  name,
  label,
  k,
  send,
  style,
}: {
  name: 'chevron-up' | 'chevron-down' | 'chevron-left' | 'chevron-right';
  label: string;
  k: KeyName;
  send: (m: Message) => void;
  style: object;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tick();
        send({ type: 'key', key: k });
      }}
      style={({ pressed }) => [s.arrow, style, pressed && { backgroundColor: c.surfacePressed }]}
    >
      <MaterialCommunityIcons name={name} size={26} color={c.text} />
    </Pressable>
  );
}

/** Round D-pad: four arrows around a 64 dp OK (Enter) button. */
export function Dpad({ send }: { send: (m: Message) => void }) {
  const c = useTheme();
  const edge = (SIZE - 48) / 2;
  return (
    <View style={[s.pad, { backgroundColor: c.surface, borderColor: c.rim }]} accessibilityLabel="Direction pad">
      <Arrow name="chevron-up" label="Up" k="up" send={send} style={{ top: 2, left: edge }} />
      <Arrow name="chevron-down" label="Down" k="down" send={send} style={{ bottom: 2, left: edge }} />
      <Arrow name="chevron-left" label="Left" k="left" send={send} style={{ left: 2, top: edge }} />
      <Arrow name="chevron-right" label="Right" k="right" send={send} style={{ right: 2, top: edge }} />
      <View style={[s.groove, { backgroundColor: c.groove }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="OK, press Enter"
          onPress={() => {
            tick();
            send({ type: 'key', key: 'enter' });
          }}
          style={({ pressed }) => [
            s.ok,
            { backgroundColor: pressed ? c.surfacePressed : c.panel, borderColor: c.rimStrong },
          ]}
        >
          <Text style={[s.okText, { color: c.text }]}>OK</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 1 },
  arrow: { position: 'absolute', width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  groove: {
    position: 'absolute',
    left: (SIZE - GROOVE) / 2 - 1,
    top: (SIZE - GROOVE) / 2 - 1,
    width: GROOVE,
    height: GROOVE,
    borderRadius: GROOVE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ok: { width: OK, height: OK, borderRadius: OK / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  okText: { fontSize: 15, fontWeight: '600', letterSpacing: 1 },
});
