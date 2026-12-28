import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, type GestureResponderEvent, type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import type { Message } from '../protocol';
import { radius, useTheme } from '../theme';
import type { AppSettings } from '../trackpad/pointer';
import { TrackpadController } from './trackpadController';

const MARGIN = 24; // dp kept clear of both side edges so Android's Back gesture cannot fire mid-drag
const PITCH = 24;

interface Props {
  send: (m: Message) => void;
  settings: AppSettings;
  /** Lights drop when the remote is not usable (paused or disconnected). */
  dim?: boolean;
}

/**
 * The trackpad surface with subtle edge indicator lights in Electric Indigo.
 * Lights near the finger brighten; drag lock turns the runway solid. Nothing animates on its own.
 */
export function Trackpad({ send, settings, dim }: Props) {
  const c = useTheme();
  const [ctl] = useState(() => new TrackpadController(send, settings));
  const [height, setHeight] = useState(0);

  useEffect(() => {
    ctl.configure(send, settings);
  }, [ctl, send, settings]);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => ctl.setReduceMotion(v));
  }, [ctl]);

  const feed = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches.map((t) => ({ id: Number(t.identifier), x: t.pageX, y: t.pageY }));
    ctl.feed(touches, touches.length ? e.nativeEvent.touches[0].locationY : null);
  };

  const rows = height > 0 ? Math.max(3, Math.floor((height - 32) / PITCH)) : 0;
  const dots = useMemo(
    () =>
      Array.from({ length: rows }, (_, i) => {
        const t = rows > 1 ? i / (rows - 1) : 1;
        const size = 3 + 2.5 * t;
        return { y: 16 + t * (height - 32) - size / 2, size, base: (dim ? 0.08 : 0.16) + (dim ? 0.08 : 0.34) * t };
      }),
    [rows, height, dim],
  );

  return (
    <View
      style={[s.pad, { backgroundColor: c.trackpad, borderColor: c.rim }]}
      onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onTouchStart={feed}
      onTouchMove={feed}
      onTouchEnd={feed}
      onTouchCancel={() => ctl.cancel()}
      accessible
      accessibilityLabel="Trackpad"
      accessibilityHint="Drag to move the pointer. Double tap to click."
      accessibilityActions={[
        { name: 'activate', label: 'Left click' },
        { name: 'longpress', label: 'Right click' },
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') send({ type: 'click', button: 'left', count: 1 });
        else if (e.nativeEvent.actionName === 'longpress') send({ type: 'click', button: 'right', count: 1 });
      }}
    >
      {(['left', 'right'] as const).map((side) =>
        dots.map((d, i) => (
          <Animated.View
            key={`${side}${i}`}
            pointerEvents="none"
            style={[
              s.dot,
              { backgroundColor: c.accent },
              side === 'left' ? { left: MARGIN } : { right: MARGIN },
              {
                top: d.y,
                width: d.size,
                height: d.size,
                borderRadius: d.size / 2,
                opacity: Animated.add(
                  ctl.fingerY.interpolate({ inputRange: [d.y - 100, d.y, d.y + 100], outputRange: [d.base, 1, d.base], extrapolate: 'clamp' }),
                  ctl.solid,
                ),
              },
            ]}
          />
        )),
      )}
    </View>
  );
}

const s = StyleSheet.create({
  pad: { flex: 1, minHeight: 160, borderRadius: radius.m, borderWidth: 1, overflow: 'hidden' },
  dot: { position: 'absolute' },
});
