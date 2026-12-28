import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { Keypair } from '../noise';
import { secureRng } from '../rng';
import { PairingClient, parsePairingUri, type PairingEvent, type PairingOffer } from '../session';
import { savePairing, type Pairing } from '../storage';
import { font, radius, space, TARGET, useTheme } from '../theme';
import { press, tick } from './haptics';
import { Text } from './Text';

type Step = 'intro' | 'scan' | 'working' | 'code' | 'error';

const PAIR_CONNECT_TIMEOUT_MS = 6_000; // TCP + Noise XXpsk3 handshake
const PAIR_APPROVAL_TIMEOUT_MS = 65_000; // host approval window is 60 s (+ 5 s grace)
const PAIR_APPROVAL_BAR_MS = 60_000;

const RING = 280;
const RING_DOTS = 16;

function Ring({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: RING_DOTS }, (_, i) => {
        const a = (i / RING_DOTS) * Math.PI * 2 - Math.PI / 2;
        const r = RING / 2 - 8;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: 5,
              height: 5,
              borderRadius: 2.5,
              backgroundColor: c.accent,
              opacity: 0.7,
              left: RING / 2 + r * Math.cos(a) - 2.5,
              top: RING / 2 + r * Math.sin(a) - 2.5,
            }}
          />
        );
      })}
      {children}
    </View>
  );
}

function Runway() {
  const c = useTheme();
  const dots = [8, 12, 18, 26, 36];
  return (
    <View style={s.runway} accessible={false}>
      {dots.map((d, i) => (
        <View
          key={i}
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: c.accent,
            opacity: 0.18 + i * 0.18,
          }}
        />
      ))}
    </View>
  );
}

export function PairingScreen({ phone, onPaired }: { phone: Keypair; onPaired: (p: Pairing) => void }) {
  const c = useTheme();
  const [step, setStep] = useState<Step>('intro');
  const [code, setCode] = useState('');
  const [addr, setAddr] = useState('');
  const [countdown] = useState(() => new Animated.Value(1));
  const [error, setError] = useState('');
  const [permission, requestPermission] = useCameraPermissions();
  const socket = useRef<WebSocket | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handled = useRef(false);

  const cleanup = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const ws = socket.current;
    socket.current = null;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try {
        ws.close();
      } catch {
        // already closed
      }
    }
  }, []);

  useEffect(() => cleanup, [cleanup]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'intro') return false;
      cleanup();
      setStep('intro');
      return true;
    });
    return () => sub.remove();
  }, [step, cleanup]);

  const fail = useCallback(
    (msg: string) => {
      cleanup();
      setError(msg);
      setStep('error');
    },
    [cleanup],
  );

  const begin = useCallback(
    (offer: PairingOffer) => {
      setAddr(offer.addr);
      setStep('working');
      let ws: WebSocket;
      try {
        ws = new WebSocket(`ws://${offer.addr}/ws`);
      } catch {
        fail("Couldn't connect to your computer. Check that both devices are on the same Wi-Fi.");
        return;
      }
      ws.binaryType = 'arraybuffer';
      socket.current = ws;
      const client: PairingClient = new PairingClient({
        rng: secureRng,
        phone,
        offer,
        send: (f) => ws.send(f),
        onEvent: (e: PairingEvent) => {
          if (e.kind === 'code') {
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(
              () => fail('Approval timed out. Start pairing again on your computer.'),
              PAIR_APPROVAL_TIMEOUT_MS,
            );
            press();
            setCode(e.code);
            setStep('code');
            countdown.setValue(1);
            Animated.timing(countdown, { toValue: 0, duration: PAIR_APPROVAL_BAR_MS, easing: Easing.linear, useNativeDriver: true }).start();
          } else if (e.kind === 'paired') {
            const pairing: Pairing = { addr: offer.addr, hostKey: e.hostKey, hostId: offer.hostId, hostName: e.hostName };
            void savePairing(pairing).then(() => {
              cleanup();
              onPaired(pairing);
            });
          } else {
            fail("Pairing didn't complete. The computer may have rejected it or the code expired.");
          }
        },
      });
      ws.onopen = () => client.start();
      ws.onmessage = (ev) => client.receive(new Uint8Array(ev.data as ArrayBuffer));
      ws.onclose = () => client.remoteClosed();
      ws.onerror = () => undefined;
      timer.current = setTimeout(
        () => fail("Couldn't reach your computer. Make sure both devices are on the same Wi-Fi and try again."),
        PAIR_CONNECT_TIMEOUT_MS,
      );
    },
    [phone, onPaired, cleanup, fail, countdown],
  );

  const onScan = useCallback(
    (data: string) => {
      if (handled.current) return;
      const offer = parsePairingUri(data);
      handled.current = true;
      if (!offer) {
        fail("That isn't a Pocket Remote code. Scan the code shown on your computer.");
        return;
      }
      tick();
      begin(offer);
    },
    [begin, fail],
  );

  const startScan = async () => {
    handled.current = false;
    if (!permission?.granted) {
      const r = await requestPermission();
      if (!r.granted) {
        setError(r.canAskAgain ? 'Pocket Remote needs the camera to read the code on your computer.' : 'Camera access is turned off. Enable it in Settings to scan the code.');
        setStep('error');
        return;
      }
    }
    setStep('scan');
  };

  if (step === 'scan') {
    return (
      <View style={[s.fill, { backgroundColor: '#09090B' }]}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onScan(data)}
        />
        <View style={s.scrim} pointerEvents="none" />
        <View style={s.frame} pointerEvents="none">
          {[s.cTL, s.cTR, s.cBL, s.cBR].map((cornerStyle, i) => (
            <View key={i} style={[s.corner, cornerStyle, { borderColor: c.accent }]} />
          ))}
        </View>
        <View style={s.scanBottom}>
          <Text style={[s.scanLabel, { color: '#FAFAFA' }]}>Point at the QR code on your computer</Text>
          <Pressable accessibilityRole="button" onPress={() => setStep('intro')} style={s.scanCancel}>
            <Text style={[s.scanCancelText, { color: '#FAFAFA' }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (step === 'intro') {
    return (
      <View style={[s.fill, { backgroundColor: c.ground }]}>
        <View style={s.introTop}>
          <Runway />
          <Text style={[s.brand, { color: c.accent }]}>POCKET REMOTE</Text>
          <Text style={[s.h, { color: c.text }]}>Pair your computer</Text>
          <Text style={[s.p, { color: c.textMuted }]}>Open Pocket Remote on your computer and choose Pair phone. Both devices must be on the same Wi-Fi.</Text>
        </View>
        <View style={s.introBottom}>
          {__DEV__ ? (
            <TextInput
              accessibilityLabel="Paste pairing link (development only)"
              placeholder="dev: paste pocketremote:// link"
              placeholderTextColor={c.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              cursorColor={c.accent}
              style={[s.dev, { borderColor: c.rim, backgroundColor: c.surface, color: c.text }]}
              onSubmitEditing={(e) => {
                handled.current = false;
                onScan(e.nativeEvent.text.trim());
              }}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={startScan}
            style={({ pressed }) => [s.primaryWide, { backgroundColor: pressed ? c.accentPressed : c.accent }]}
          >
            <Text style={[s.primaryText, { color: c.onAccent }]}>Scan QR code</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[s.fill, { backgroundColor: c.ground }]}>
      <View style={[s.fill, s.center]}>
        {step === 'working' && (
          <>
            <Runway />
            <Text style={[s.h, { color: c.text }]}>Connecting to your computer…</Text>
            <Text style={[s.addrPill, { color: c.textMuted, backgroundColor: c.surface, borderColor: c.rim }]}>{addr}</Text>
          </>
        )}
        {step === 'code' && (
          <>
            <Text style={[s.addrPill, { color: c.textMuted, backgroundColor: c.surface, borderColor: c.rim, marginBottom: space.m }]}>
              Pairing with {addr}
            </Text>
            <Ring>
              <Text style={[s.code, { color: c.accent }]} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
                {code.slice(0, 3)} {code.slice(3)}
              </Text>
            </Ring>
            <Text style={[s.p, { color: c.textMuted, marginTop: space.l }]}>
              Approve on your computer. Check that the code matches the one shown there.
            </Text>
            <View style={[s.track, { backgroundColor: c.surface }]} accessible={false}>
              <Animated.View style={[s.trackFill, { backgroundColor: c.accent, transform: [{ scaleX: countdown }] }]} />
            </View>
          </>
        )}
        {step === 'error' && (
          <>
            <Text style={[s.h, { color: c.text }]}>Couldn&apos;t pair</Text>
            <Text style={[s.p, { color: c.textMuted }]} accessibilityLiveRegion="polite">
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={startScan}
              style={({ pressed }) => [s.primary, { backgroundColor: pressed ? c.accentPressed : c.accent }]}
            >
              <Text style={[s.primaryText, { color: c.onAccent }]}>Try again</Text>
            </Pressable>
            {permission && !permission.granted && !permission.canAskAgain ? (
              <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={s.ghost}>
                <Text style={[s.ghostText, { color: c.textMuted }]}>Open Settings</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
      {step === 'working' || step === 'code' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            cleanup();
            setStep('intro');
          }}
          style={s.cancel}
        >
          <Text style={[s.ghostText, { color: c.textMuted }]}>Cancel</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const FRAME = 240;
const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.l },
  runway: { alignItems: 'center', gap: space.s, marginBottom: space.l },
  brand: { fontSize: 12, fontWeight: '600', letterSpacing: 1.6, marginBottom: space.xs },
  h: { textAlign: 'center', fontSize: 22, fontWeight: '600', letterSpacing: -0.3, marginBottom: space.s },
  p: { textAlign: 'center', fontSize: 15, maxWidth: 300, marginBottom: space.l, lineHeight: 22 },
  addrPill: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  code: { fontSize: 52, fontWeight: '600', letterSpacing: 6, fontVariant: ['tabular-nums'] },
  track: { width: 200, height: 3, borderRadius: 2, overflow: 'hidden', marginTop: space.s },
  trackFill: { height: 3, transformOrigin: 'left' },
  cancel: { minHeight: TARGET, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: space.l, marginBottom: space.l },
  introTop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.l },
  introBottom: { paddingHorizontal: space.m, paddingBottom: space.l + 8, gap: space.s },
  primaryWide: { minHeight: 54, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 50, minWidth: 200, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l },
  primaryText: { fontSize: 16, fontWeight: '600', letterSpacing: 0.2 },
  dev: { height: TARGET, fontFamily: font.regular, borderRadius: radius.m, borderWidth: 1, paddingHorizontal: space.m },
  ghost: { minHeight: TARGET, minWidth: 120, alignItems: 'center', justifyContent: 'center', marginTop: space.s },
  ghostText: { fontSize: 15, fontWeight: '500' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(9,9,11,0.42)' },
  frame: { position: 'absolute', left: '50%', top: '38%', width: FRAME, height: FRAME, marginLeft: -FRAME / 2, marginTop: -FRAME / 2 },
  corner: { position: 'absolute', width: 28, height: 28 },
  cTL: { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 12 },
  cTR: { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 12 },
  cBL: { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 12 },
  cBR: { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 12 },
  scanBottom: { position: 'absolute', left: 0, right: 0, bottom: 48, alignItems: 'center', gap: space.m },
  scanLabel: { fontSize: 15, fontWeight: '500', textAlign: 'center' },
  scanCancel: {
    minHeight: TARGET,
    minWidth: 120,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(9,9,11,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.l,
  },
  scanCancelText: { fontSize: 15, fontWeight: '500' },
});
