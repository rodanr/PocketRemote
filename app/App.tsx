import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, useFonts } from '@expo-google-fonts/manrope';
import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import pkg from './package.json';
import { type Keypair } from './src/noise';
import { secureRng } from './src/rng';
import { clearPairing, loadOrCreatePhoneKeys, loadPairing, loadSettings, saveSettings, type Pairing } from './src/storage';
import { darkPalette, lightPalette, radius, space, TARGET, ThemeProvider, useTheme } from './src/theme';
import { DEFAULT_SETTINGS, type AppSettings } from './src/trackpad/pointer';
import { checkForUpdate } from './src/updates';
import { useRemote } from './src/useRemote';
import { ConnectionDialog } from './src/ui/ConnectionDialog';
import { setHapticsEnabled } from './src/ui/haptics';
import { KeyboardBar } from './src/ui/KeyboardBar';
import { MainPage } from './src/ui/MainPage';
import { MorePage } from './src/ui/MorePage';
import { Pager } from './src/ui/Pager';
import { PairingScreen } from './src/ui/PairingScreen';
import { SettingsScreen, type UpdateUiState } from './src/ui/SettingsScreen';
import { StatusHeader } from './src/ui/StatusHeader';
import { Text } from './src/ui/Text';
import { Trackpad } from './src/ui/Trackpad';

interface Boot {
  phone: Keypair;
  pairing: Pairing | null;
  settings: AppSettings;
}

function Remote({
  pairing,
  phone,
  settings,
  onChangeSettings,
  onForget,
}: {
  pairing: Pairing;
  phone: Keypair;
  settings: AppSettings;
  onChangeSettings: (s: AppSettings) => void;
  onForget: () => void;
}) {
  const c = useTheme();
  const { state, send, reconnect } = useRemote(pairing, phone);
  const [typing, setTyping] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [kb, setKb] = useState(0);
  const [updateState, setUpdateState] = useState<UpdateUiState>({ status: 'idle' });
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const connected = state.phase === 'connected';
  const usable = connected && !state.status?.paused;

  const runUpdateCheck = useCallback(() => {
    setUpdateState({ status: 'checking' });
    void checkForUpdate(pkg.version).then((res) => {
      if (res.kind === 'available') setUpdateState({ status: 'available', info: res.info });
      else if (res.kind === 'up_to_date') setUpdateState({ status: 'up_to_date' });
      else setUpdateState({ status: 'failed', message: res.message });
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void checkForUpdate(pkg.version).then((res) => {
      if (!cancelled && res.kind === 'available') {
        setUpdateState({ status: 'available', info: res.info });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setHapticsEnabled(settings.haptics);
  }, [settings.haptics]);
  useEffect(() => {
    if (!settings.keepAwake) return;
    void activateKeepAwakeAsync('remote');
    return () => {
      void deactivateKeepAwake('remote');
    };
  }, [settings.keepAwake]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKb(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKb(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (!sheet) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSheet(false);
      return true;
    });
    return () => sub.remove();
  }, [sheet]);

  const header = (
    <StatusHeader
      state={state}
      hostName={pairing.hostName}
      profile={state.status?.profile ?? 'generic'}
      showProfile={(state.status?.profiles.length ?? 0) > 1}
      hasUpdate={updateState.status === 'available'}
      onReconnect={reconnect}
      onSettings={() => setSheet(true)}
    />
  );

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.ground }]} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      {sheet ? (
        <SettingsScreen
          settings={settings}
          hostName={pairing.hostName}
          addr={pairing.addr}
          appVersion={pkg.version}
          updateState={updateState}
          onCheckUpdate={runUpdateCheck}
          onChange={onChangeSettings}
          onBack={() => setSheet(false)}
          onForget={() => {
            setSheet(false);
            onForget();
          }}
        />
      ) : (
        <View style={[s.body, kb > 0 && { paddingBottom: space.m + kb }]}>
          {header}
          <View style={s.stage}>
            {landscape ? (
              <Trackpad send={send} settings={settings} dim={!usable} />
            ) : (
              <>
                <KeyboardBar send={send} onTyping={setTyping} />
                {!typing ? (
                  <View style={[s.controls, !usable && s.dim]} pointerEvents={usable ? 'auto' : 'none'}>
                    <Pager pages={[<MainPage key="main" send={send} active={usable} />, <MorePage key="more" send={send} />]} />
                  </View>
                ) : null}
                <Trackpad send={send} settings={settings} dim={!usable} />
              </>
            )}
            <ConnectionDialog state={state} addr={pairing.addr} onReconnect={reconnect} onRescan={onForget} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function BootError({ onRetry }: { onRetry: () => void }) {
  const c = useTheme();
  return (
    <SafeAreaView style={[s.screen, s.center, { backgroundColor: c.ground }]}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <Text style={[s.errTitle, { color: c.text }]}>Couldn&apos;t load secure storage</Text>
      <Text style={[s.errBody, { color: c.textMuted }]}>Unlock your phone and try again.</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={[s.errBtn, { backgroundColor: c.accent }]}>
        <Text style={[s.errBtnText, { color: c.onAccent }]}>Try again</Text>
      </Pressable>
    </SafeAreaView>
  );
}

function Shell({
  fontsReady,
  boot,
  bootFailed,
  onRetryBoot,
  onPaired,
  onChangeSettings,
  onForget,
}: {
  fontsReady: boolean;
  boot: Boot | null;
  bootFailed: boolean;
  onRetryBoot: () => void;
  onPaired: (p: Pairing) => void;
  onChangeSettings: (s: AppSettings) => void;
  onForget: () => void;
}) {
  const c = useTheme();
  if (bootFailed) return <BootError onRetry={onRetryBoot} />;
  if (!fontsReady || !boot) {
    return (
      <View style={[s.root, { backgroundColor: c.ground }]}>
        <StatusBar style={c.dark ? 'light' : 'dark'} />
      </View>
    );
  }
  if (boot.pairing) {
    return (
      <Remote
        key={boot.pairing.hostId}
        pairing={boot.pairing}
        phone={boot.phone}
        settings={boot.settings}
        onChangeSettings={onChangeSettings}
        onForget={onForget}
      />
    );
  }
  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.ground }]}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <PairingScreen phone={boot.phone} onPaired={onPaired} />
    </SafeAreaView>
  );
}

export default function App() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [bootFailed, setBootFailed] = useState(false);
  const [bootSeq, setBootSeq] = useState(0);
  const [fontsReady] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [phone, pairing, settings] = await Promise.all([
          loadOrCreatePhoneKeys(secureRng),
          loadPairing(),
          loadSettings().catch(() => DEFAULT_SETTINGS),
        ]);
        if (!cancelled) {
          setBootFailed(false);
          setBoot({ phone, pairing, settings });
        }
      } catch {
        if (!cancelled) setBootFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bootSeq]);

  const changeSettings = useCallback((settings: AppSettings) => {
    setBoot((b) => (b ? { ...b, settings } : b));
    void saveSettings(settings);
  }, []);

  const forget = useCallback(() => {
    void clearPairing().then(() => setBoot((b) => (b ? { ...b, pairing: null } : b)));
  }, []);

  const onPaired = useCallback((pairing: Pairing) => {
    setBoot((b) => (b ? { ...b, pairing } : b));
  }, []);

  const systemScheme = useColorScheme();
  const rootGround = systemScheme === 'light' ? lightPalette.ground : darkPalette.ground;

  return (
    <SafeAreaProvider style={{ backgroundColor: rootGround }}>
      <ThemeProvider preference={boot?.settings.theme ?? DEFAULT_SETTINGS.theme}>
        <Shell
          fontsReady={fontsReady}
          boot={boot}
          bootFailed={bootFailed}
          onRetryBoot={() => {
            setBootFailed(false);
            setBootSeq((n) => n + 1);
          }}
          onPaired={onPaired}
          onChangeSettings={changeSettings}
          onForget={forget}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  screen: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.l, gap: space.s },
  body: { flex: 1, paddingHorizontal: space.m, paddingTop: space.s, paddingBottom: space.m, gap: space.s },
  stage: { flex: 1, gap: space.s },
  controls: { gap: space.s, marginBottom: space.s },
  dim: { opacity: 0.45 },
  errTitle: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
  errBody: { fontSize: 15, textAlign: 'center', marginBottom: space.s },
  errBtn: { minHeight: TARGET, minWidth: 160, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l },
  errBtnText: { fontSize: 15, fontWeight: '600' },
});
