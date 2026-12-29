import '../lib/runs';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { C } from '../lib/theme';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }) });

export default function Layout() {
  return <><StatusBar style="light" /><Tabs screenOptions={{ headerShown: false, tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line, height: 80, paddingTop: 10, paddingBottom: 21 }, tabBarActiveTintColor: C.lime, tabBarInactiveTintColor: C.muted, tabBarLabelStyle: { fontSize: 10, fontWeight: '800', letterSpacing: 1 } }}>
    <Tabs.Screen name="index" options={{ title: 'TODAY', tabBarIcon: ({ color }) => <Ionicons name="home-outline" color={String(color)} size={22} /> }} />
    <Tabs.Screen name="run" options={{ title: 'RUN', tabBarIcon: ({ color }) => <Ionicons name="radio-button-on-outline" color={String(color)} size={24} /> }} />
    <Tabs.Screen name="history" options={{ title: 'JOURNAL', tabBarIcon: ({ color }) => <Ionicons name="calendar-outline" color={String(color)} size={22} /> }} />
    <Tabs.Screen name="connect" options={{ title: 'CONNECT', tabBarIcon: ({ color }) => <Ionicons name="link-outline" color={String(color)} size={23} /> }} />
  </Tabs></>;
}
