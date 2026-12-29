import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C } from '../lib/theme';

export function Label({ children, color = C.muted }: { children: React.ReactNode; color?: string }) {
  return <Text style={[styles.label, { color }]}>{children}</Text>;
}
export function Action({ title, icon, onPress, secondary = false, disabled = false }: { title: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.action, secondary && styles.secondary, (disabled || pressed) && { opacity: .65 }]}>
    <Text style={[styles.actionText, secondary && { color: C.white }]}>{title}</Text>{icon && <Ionicons name={icon} size={20} color={secondary ? C.white : C.bg} />}
  </Pressable>;
}
export function SectionHeader({ eyebrow, title, right }: { eyebrow: string; title: string; right?: React.ReactNode }) {
  return <View style={styles.heading}><View><Label>{eyebrow}</Label><Text style={styles.title}>{title}</Text></View>{right}</View>;
}
export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return <View style={styles.stat}><Label>{label}</Label><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}><Text style={styles.value}>{value}</Text>{unit && <Text style={styles.unit}>{unit}</Text>}</View></View>;
}
export function Card({ children, style }: { children: React.ReactNode; style?: object }) { return <View style={[styles.card, style]}>{children}</View>; }
export function Glow({ children }: { children: React.ReactNode }) { return <LinearGradient colors={['#D7FE48', '#B4EA42']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.glow}>{children}</LinearGradient>; }
export const styles = StyleSheet.create({
  label: { fontSize: 10, letterSpacing: 2.3, fontWeight: '800', textTransform: 'uppercase' },
  action: { height: 62, borderRadius: 18, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 12 },
  secondary: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line },
  actionText: { color: C.bg, fontSize: 16, fontWeight: '900', letterSpacing: .5 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 19 },
  title: { color: C.white, fontSize: 26, fontWeight: '900', letterSpacing: -.6, marginTop: 6 },
  stat: { gap: 8 },
  value: { color: C.white, fontSize: 29, fontWeight: '900', letterSpacing: -1 },
  unit: { color: C.muted, fontWeight: '700', fontSize: 13 },
  card: { backgroundColor: C.panel, borderRadius: 23, padding: 22, borderColor: C.line, borderWidth: 1 },
  glow: { backgroundColor: C.lime, borderRadius: 28, overflow: 'hidden' },
});
