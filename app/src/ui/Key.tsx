import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { radius, TARGET, useTheme } from '../theme';
import { tick } from './haptics';
import { Text } from './Text';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface KeyProps {
  /** Spoken by TalkBack: say the action in words ("Previous tab"). */
  label: string;
  icon?: IconName;
  iconSize?: number;
  /** Visible text. Keys on the same page use the same text size. */
  text?: string;
  textSize?: number;
  onPress: () => void;
  /** The one lead action on the screen: Electric Indigo. */
  lead?: boolean;
  /** Repeat while held (volume). */
  repeat?: boolean;
  /** Red-tinted edge so a destructive action is easy to tell apart (Close tab). */
  danger?: boolean;
  flex?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

const REPEAT_DELAY = 350;
const REPEAT_EVERY = 110;

export function Key({ label, icon, iconSize = 24, text, textSize = 15, onPress, lead, repeat, danger, flex = 1, height = 48, style }: KeyProps) {
  const c = useTheme();
  const timer = useRef<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval> | null>(null);
  const [pressed, setPressed] = useState(false);
  const [scale] = useState(() => new Animated.Value(1));

  const stop = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current as ReturnType<typeof setTimeout>);
      clearInterval(timer.current as ReturnType<typeof setInterval>);
      timer.current = null;
    }
  };
  useEffect(() => stop, []);

  const fire = () => {
    tick();
    onPress();
  };
  const spring = (to: number, speed: number, bounciness: number) =>
    Animated.spring(scale, { toValue: to, speed, bounciness, useNativeDriver: true }).start();

  const bg = danger
    ? pressed
      ? c.dangerSoft
      : c.surface
    : lead
      ? pressed
        ? c.accentPressed
        : c.accent
      : pressed
        ? c.surfacePressed
        : c.surface;
  const borderColor = danger ? c.dangerBorder : lead ? c.accentBorder : c.rim;
  const ink = lead ? c.onAccent : danger ? c.danger : c.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={repeat ? undefined : fire}
      onPressIn={() => {
        setPressed(true);
        spring(0.96, 50, 0);
        if (repeat) {
          fire();
          timer.current = setTimeout(() => {
            timer.current = setInterval(fire, REPEAT_EVERY);
          }, REPEAT_DELAY);
        }
      }}
      onPressOut={() => {
        setPressed(false);
        spring(1, 24, 6);
        if (repeat) stop();
      }}
      style={[{ flex, minHeight: Math.max(height, TARGET) }, style]}
    >
      <Animated.View style={[s.face, { backgroundColor: bg, borderColor, transform: [{ scale }] }]}>
        {icon ? <MaterialCommunityIcons name={icon} size={iconSize} color={ink} /> : null}
        {text ? (
          <Text style={[s.text, { fontSize: textSize, color: ink }]} numberOfLines={2}>
            {text}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  face: { flex: 1, borderRadius: radius.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 10 },
  text: { fontWeight: '500', letterSpacing: 0.1, flexShrink: 1, textAlign: 'center' },
});
