import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { radius, space, TARGET, useTheme } from '../theme';
import type { AppSettings, ThemePreference } from '../trackpad/pointer';
import type { UpdateInfo } from '../updates';
import { tick } from './haptics';
import { Text } from './Text';

export type UpdateUiState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'up_to_date' }
  | { status: 'available'; info: UpdateInfo }
  | { status: 'failed'; message: string };

interface Props {
  settings: AppSettings;
  hostName: string;
  addr: string;
  appVersion: string;
  updateState: UpdateUiState;
  onCheckUpdate: () => void;
  onChange: (s: AppSettings) => void;
  onBack: () => void;
  onForget: () => void;
}

const GESTURES: [string, string][] = [
  ['One finger', 'Move the pointer'],
  ['Tap', 'Left click'],
  ['Two-finger tap', 'Right click'],
  ['Press and hold, then drag', 'Drag'],
  ['Two fingers', 'Scroll'],
  ['Three-finger tap', 'Play / Pause'],
];

const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Black' },
  { id: 'light', label: 'White' },
];

function Stepper({ label, value, display, onDec, onInc }: { label: string; value: number; display: string; onDec: () => void; onInc: () => void }) {
  const c = useTheme();
  return (
    <View style={s.row}>
      <Text style={[s.rowLabel, { color: c.text }]}>{label}</Text>
      <View style={s.stepper} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: display }}>
        <Pressable
          accessibilityLabel={`Decrease ${label}`}
          onPress={() => {
            tick();
            onDec();
          }}
          style={({ pressed }) => [s.step, { backgroundColor: pressed ? c.surfacePressed : c.ground, borderColor: c.rim }]}
        >
          <Text style={[s.stepText, { color: c.text }]}>−</Text>
        </Pressable>
        <Text style={[s.stepVal, { color: c.text }]} aria-hidden={value < 0}>
          {display}
        </Text>
        <Pressable
          accessibilityLabel={`Increase ${label}`}
          onPress={() => {
            tick();
            onInc();
          }}
          style={({ pressed }) => [s.step, { backgroundColor: pressed ? c.surfacePressed : c.ground, borderColor: c.rim }]}
        >
          <Text style={[s.stepText, { color: c.text }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Full-screen settings page with grouped cards and a back arrow (Android Back also returns). */
export function SettingsScreen({
  settings,
  hostName,
  addr,
  appVersion,
  updateState,
  onCheckUpdate,
  onChange,
  onBack,
  onForget,
}: Props) {
  const c = useTheme();
  const [confirmForget, setConfirmForget] = useState(false);

  const updateSubtitle =
    updateState.status === 'checking'
      ? 'Checking GitHub…'
      : updateState.status === 'up_to_date'
        ? `v${appVersion} · Up to date`
        : updateState.status === 'available'
          ? `v${updateState.info.version} available`
          : updateState.status === 'failed'
            ? updateState.message
            : `v${appVersion}`;

  return (
    <View style={[s.screen, { backgroundColor: c.ground }]}>
      <View style={s.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          style={({ pressed }) => [s.back, { backgroundColor: pressed ? c.surfacePressed : c.surface, borderColor: c.rim }]}
        >
          <MaterialCommunityIcons name="arrow-left" size={22} color={c.text} />
        </Pressable>
        <Text style={[s.title, { color: c.text }]} accessibilityRole="header">
          Settings
        </Text>
      </View>

      <ScrollView contentContainerStyle={s.content}>
        <Text style={[s.section, { color: c.textMuted, marginTop: space.xs }]} accessibilityRole="header">
          Appearance
        </Text>
        <View style={[s.segmentWrap, { backgroundColor: c.panel, borderColor: c.hairline }]}>
          {THEMES.map((opt) => {
            const active = settings.theme === opt.id;
            return (
              <Pressable
                key={opt.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  tick();
                  onChange({ ...settings, theme: opt.id });
                }}
                style={[s.segment, active && { backgroundColor: c.accent }]}
              >
                <Text style={[s.segmentText, { color: active ? c.onAccent : c.textMuted }]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[s.section, { color: c.textMuted }]} accessibilityRole="header">
          Pointer
        </Text>
        <View style={[s.card, { backgroundColor: c.panel, borderColor: c.hairline }]}>
          <Stepper
            label="Speed"
            value={settings.speed}
            display={`${settings.speed.toFixed(2)}×`}
            onDec={() => onChange({ ...settings, speed: Math.max(0.5, round(settings.speed - 0.25)) })}
            onInc={() => onChange({ ...settings, speed: Math.min(4, round(settings.speed + 0.25)) })}
          />
          <View style={[s.divider, { backgroundColor: c.hairline }]} />
          <Stepper
            label="Acceleration"
            value={settings.acceleration}
            display={`${Math.round(settings.acceleration * 100)}%`}
            onDec={() => onChange({ ...settings, acceleration: Math.max(0, round(settings.acceleration - 0.25)) })}
            onInc={() => onChange({ ...settings, acceleration: Math.min(1, round(settings.acceleration + 0.25)) })}
          />
          <View style={[s.divider, { backgroundColor: c.hairline }]} />
          <Stepper
            label="Scroll speed"
            value={settings.scrollSpeed}
            display={`${settings.scrollSpeed.toFixed(2)}×`}
            onDec={() => onChange({ ...settings, scrollSpeed: Math.max(0.5, round(settings.scrollSpeed - 0.25)) })}
            onInc={() => onChange({ ...settings, scrollSpeed: Math.min(3, round(settings.scrollSpeed + 0.25)) })}
          />
          <View style={[s.divider, { backgroundColor: c.hairline }]} />
          <View style={s.row}>
            <Text style={[s.rowLabel, { color: c.text }]}>Natural scroll</Text>
            <Switch
              value={settings.naturalScroll}
              onValueChange={(v) => onChange({ ...settings, naturalScroll: v })}
              trackColor={{ true: c.accent, false: c.rim }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Natural scroll"
            />
          </View>
        </View>

        <Text style={[s.section, { color: c.textMuted }]} accessibilityRole="header">
          General
        </Text>
        <View style={[s.card, { backgroundColor: c.panel, borderColor: c.hairline }]}>
          <View style={s.row}>
            <Text style={[s.rowLabel, { color: c.text }]}>Vibration</Text>
            <Switch
              value={settings.haptics}
              onValueChange={(v) => onChange({ ...settings, haptics: v })}
              trackColor={{ true: c.accent, false: c.rim }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Vibration"
            />
          </View>
          <View style={[s.divider, { backgroundColor: c.hairline }]} />
          <View style={s.row}>
            <Text style={[s.rowLabel, { color: c.text }]}>Keep screen on</Text>
            <Switch
              value={settings.keepAwake}
              onValueChange={(v) => onChange({ ...settings, keepAwake: v })}
              trackColor={{ true: c.accent, false: c.rim }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Keep screen on"
            />
          </View>
        </View>

        <Text style={[s.section, { color: c.textMuted }]} accessibilityRole="header">
          Trackpad gestures
        </Text>
        <View style={[s.card, { backgroundColor: c.panel, borderColor: c.hairline }]}>
          {GESTURES.map(([how, what], idx) => (
            <View key={how}>
              {idx > 0 ? <View style={[s.divider, { backgroundColor: c.hairline }]} /> : null}
              <View style={s.gesture} accessible accessibilityLabel={`${how}: ${what}`}>
                <Text style={[s.how, { color: c.text }]}>{how}</Text>
                <Text style={[s.what, { color: c.textMuted }]}>{what}</Text>
              </View>
            </View>
          ))}
        </View>

        <Text style={[s.section, { color: c.textMuted }]} accessibilityRole="header">
          Paired computer
        </Text>
        <View style={[s.card, { backgroundColor: c.panel, borderColor: c.hairline, gap: space.s }]}>
          <View style={s.hostRow}>
            <Text style={[s.rowLabel, { color: c.text, fontWeight: '600' }]}>{hostName}</Text>
            <Text style={[s.addr, { color: c.textMuted }]}>{addr}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tick();
              if (confirmForget) onForget();
              else setConfirmForget(true);
            }}
            style={({ pressed }) => [
              s.forget,
              {
                backgroundColor: confirmForget || pressed ? c.dangerSoft : c.ground,
                borderColor: c.dangerBorder,
              },
            ]}
          >
            <Text style={[s.forgetText, { color: c.danger }]}>
              {confirmForget ? 'Tap again to forget this computer' : 'Forget this computer'}
            </Text>
          </Pressable>
        </View>
        <Text style={[s.section, { color: c.textMuted }]} accessibilityRole="header">
          Updates
        </Text>
        <View style={[s.card, { backgroundColor: c.panel, borderColor: c.hairline, gap: space.s }]}>
          <View style={s.hostRow}>
            <Text style={[s.rowLabel, { color: c.text, fontWeight: '600' }]}>Pocket Remote</Text>
            <Text style={[s.addr, { color: updateState.status === 'available' ? c.accent : c.textMuted }]}>
              {updateSubtitle}
            </Text>
          </View>
          {updateState.status === 'available' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                tick();
                void Linking.openURL(updateState.info.downloadUrl);
              }}
              style={({ pressed }) => [
                s.updateLead,
                { backgroundColor: pressed ? c.accentPressed : c.accent },
              ]}
            >
              <Text style={[s.updateLeadText, { color: c.onAccent }]}>
                Download v{updateState.info.version} APK
              </Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              disabled={updateState.status === 'checking'}
              onPress={() => {
                tick();
                onCheckUpdate();
              }}
              style={({ pressed }) => [
                s.updateBtn,
                {
                  backgroundColor: pressed ? c.surfacePressed : c.ground,
                  borderColor: c.rim,
                  opacity: updateState.status === 'checking' ? 0.6 : 1,
                },
              ]}
            >
              <Text style={[s.updateBtnText, { color: c.text }]}>
                {updateState.status === 'checking' ? 'Checking…' : 'Check for updates'}
              </Text>
            </Pressable>
          )}
        </View>
        <Text style={[s.brandFoot, { color: c.textMuted }]}>Pocket Remote · v{appVersion}</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingTop: space.s, minHeight: 56 },
  back: { width: TARGET, height: TARGET, borderRadius: radius.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '600', letterSpacing: -0.2 },
  content: { padding: space.m, paddingBottom: space.l * 2 },
  section: { fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: space.m, marginBottom: space.s, marginLeft: space.xs },
  card: { borderRadius: radius.m, borderWidth: 1, paddingHorizontal: space.m, paddingVertical: space.s },
  divider: { height: 1 },
  segmentWrap: { flexDirection: 'row', borderRadius: radius.m, borderWidth: 1, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  rowLabel: { fontSize: 15 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 42, height: 42, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  stepText: { fontSize: 20, fontWeight: '500' },
  stepVal: { minWidth: 62, textAlign: 'center', fontSize: 15, fontVariant: ['tabular-nums'] },
  gesture: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11 },
  how: { fontSize: 14 },
  what: { fontSize: 14 },
  hostRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, paddingBottom: 2 },
  addr: { fontSize: 13, fontVariant: ['tabular-nums'] },
  forget: { minHeight: TARGET, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginVertical: 4 },
  forgetText: { fontSize: 15, fontWeight: '600' },
  updateBtn: { minHeight: TARGET, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginVertical: 4 },
  updateBtnText: { fontSize: 15, fontWeight: '600' },
  updateLead: { minHeight: TARGET, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  updateLeadText: { fontSize: 15, fontWeight: '600' },
  brandFoot: { fontSize: 12, textAlign: 'center', marginTop: space.l, opacity: 0.7 },
});
