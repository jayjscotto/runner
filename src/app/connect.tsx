import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Action, Card, Label, SectionHeader } from '../components/ui';
import { C } from '../lib/theme';
import { available, configured, connect, disconnect, getRecovery, getToken, Provider } from '../lib/integrations';

export default function Connect() {
  const [linked, setLinked] = useState({ strava: false, whoop: false });
  const [enabled, setEnabled] = useState({ strava: false, whoop: false });
  const [recovery, setRecovery] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const [strava, whoop] = await Promise.all([getToken('strava'), getToken('whoop')]);
    setLinked({ strava: !!strava, whoop: !!whoop });
    if (configured) available().then(setEnabled).catch(() => undefined);
    if (whoop && configured) getRecovery().then(setRecovery).catch(() => undefined);
  }, []);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  async function link(provider: Provider) {
    setBusy(true);
    try { if (await connect(provider)) await refresh(); }
    catch (error) { Alert.alert('Connection failed', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  function unlink(provider: Provider) {
    Alert.alert(`Disconnect ${provider.toUpperCase()}?`, 'Your saved runs will stay on this phone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Disconnect', style: 'destructive', onPress: async () => { await disconnect(provider); await refresh(); } }]);
  }
  return <ScrollView style={s.screen} contentContainerStyle={s.content}>
    <SectionHeader eyebrow="YOUR RUNNING ECOSYSTEM" title="Connect the dots." right={<Ionicons name="link" size={26} color={C.lime} />} />
    <Text style={s.intro}>Your miles are yours. Bring your favorite tools along for the ride.</Text>
    <Card style={{ marginTop: 24, marginBottom: 14 }}><View style={s.row}><View style={[s.icon, { backgroundColor: '#FC4C02' }]}><Ionicons name="pulse" color={C.white} size={26} /></View><View style={{ flex: 1 }}><Text style={s.name}>Strava</Text><Text style={s.desc}>Share your GPS runs when you finish.</Text></View></View><View style={s.status}><View style={[s.dot, { backgroundColor: linked.strava ? C.lime : C.muted }]} /><Label color={linked.strava ? C.lime : C.muted}>{linked.strava ? 'CONNECTED' : enabled.strava ? 'READY TO CONNECT' : 'SETUP REQUIRED'}</Label></View><Action title={linked.strava ? 'DISCONNECT STRAVA' : 'CONNECT STRAVA'} onPress={() => linked.strava ? unlink('strava') : link('strava')} secondary={linked.strava} disabled={busy || (!linked.strava && !enabled.strava)} /></Card>
    <Card><View style={s.row}><View style={[s.icon, { backgroundColor: '#ECEEEB' }]}><Ionicons name="heart" color={C.bg} size={24} /></View><View style={{ flex: 1 }}><Text style={s.name}>WHOOP</Text><Text style={s.desc}>See your latest recovery score.</Text></View></View><View style={s.status}><View style={[s.dot, { backgroundColor: linked.whoop ? C.lime : C.muted }]} /><Label color={linked.whoop ? C.lime : C.muted}>{linked.whoop ? 'CONNECTED' : enabled.whoop ? 'READY TO CONNECT' : 'SETUP REQUIRED'}</Label></View>{linked.whoop && <Text style={s.recovery}>{recovery == null ? 'Recovery data unavailable' : `${recovery}% RECOVERY`}</Text>}<Action title={linked.whoop ? 'DISCONNECT WHOOP' : 'CONNECT WHOOP'} onPress={() => linked.whoop ? unlink('whoop') : link('whoop')} secondary={linked.whoop} disabled={busy || (!linked.whoop && !enabled.whoop)} /></Card>
    <View style={s.privacy}><Ionicons name="shield-checkmark-outline" color={C.lime} size={19} /><Text style={s.privacyText}>Runs stay on this device. Connections are optional. Tokens are kept in secure device storage.</Text></View>
    {!configured && <Text style={s.setup}>To enable connections, deploy the companion service and configure EXPO_PUBLIC_API_URL. See README for setup.</Text>}
  </ScrollView>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: C.bg }, content: { paddingHorizontal: 24, paddingTop: 67, paddingBottom: 40 }, intro: { color: C.muted, fontSize: 15, lineHeight: 23, marginTop: 7 }, row: { flexDirection: 'row', gap: 14, alignItems: 'center' }, icon: { width: 52, height: 52, borderRadius: 15, justifyContent: 'center', alignItems: 'center' }, name: { color: C.white, fontSize: 21, fontWeight: '900' }, desc: { color: C.muted, fontSize: 12, marginTop: 5 }, status: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 23, marginBottom: 20 }, dot: { height: 7, width: 7, borderRadius: 4 }, recovery: { color: C.lime, fontWeight: '900', fontSize: 28, marginBottom: 20 }, privacy: { flexDirection: 'row', gap: 10, marginTop: 27, alignItems: 'center' }, privacyText: { color: C.muted, fontSize: 12, lineHeight: 18, flex: 1 }, setup: { color: C.orange, marginTop: 20, lineHeight: 20, fontSize: 12 } });
