import { StyleSheet, View } from 'react-native';
import { space, useTheme } from '../theme';
import { Text } from './Text';

/** A tiny muted title above a group of keys, so groups cannot be mistaken for one another. */
export function Group({ title, children, flex }: { title: string; children: React.ReactNode; flex?: number }) {
  const c = useTheme();
  return (
    <View style={{ flex }}>
      <Text style={[s.title, { color: c.textMuted }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={flex ? { flex: 1 } : undefined}>{children}</View>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: space.xs, marginLeft: space.xs },
});
