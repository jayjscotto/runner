import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Label, SectionHeader } from '../components/ui';
import { C } from '../lib/theme';
import { getToken, uploadRun } from '../lib/integrations';
import { getHistory, MILE, miles, pace, Run, streaks } from '../lib/runs';

export default function History() {
  const [runs, setRuns] = useState<Run[]>([]);
  useFocusEffect(useCallback(() => { getHistory().then(setRuns); }, []));
  const stats = streaks(runs);
  async function share(run: Run) {
    try {
      if (!await getToken('strava')) { Alert.alert('Connect Strava first', 'Open the Connect tab, then return here to share your run.'); return; }
      const result = await uploadRun(run);
      setRuns(await getHistory());
      Alert.alert('Sent to Strava', result.activity_id ? 'Your activity is ready.' : 'Strava is processing your GPS upload. It may take a moment to appear.');
    } catch (error) { Alert.alert('Could not share run', error instanceof Error ? error.message : 'Try again later.'); }
  }
  const distance = runs.reduce((sum, run) => sum + run.distanceMeters, 0);
  return <ScrollView style={s.screen} contentContainerStyle={s.content}>
    <SectionHeader eyebrow="THE PROOF IS IN THE MILES" title="Your journal." right={<Ionicons name="calendar-outline" color={C.lime} size={26} />} />
    <View style={s.summary}><View><Label>QUALIFYING DAYS</Label><Text style={s.total}>{stats.totalDays}</Text></View><View><Label>TOTAL MILES</Label><Text style={s.total}>{miles(distance).toFixed(1)}</Text></View></View>
    <Text style={s.chapter}>THE RUN LOG <Text style={{ color: C.muted }}> / {runs.length} ENTRIES</Text></Text>
    {!runs.length && <Card><Ionicons name="trail-sign-outline" color={C.lime} size={36} /><Text style={s.emptyTitle}>Your story starts here.</Text><Text style={s.empty}>Finish a run to make your first entry. Every mile has a story.</Text></Card>}
    {runs.map((run, index) => <Card key={run.id} style={{ marginBottom: 12 }}><View style={s.row}><View style={s.badge}><Text style={s.badgeText}>{String(runs.length - index).padStart(2, '0')}</Text></View><View style={{ flex: 1 }}><Text style={s.date}>{new Date(run.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</Text><Text style={s.time}>{new Date(run.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {run.distanceMeters >= MILE ? 'DAILY MILE ✓' : 'SHORT RUN'}</Text></View><Ionicons name={run.distanceMeters >= MILE ? 'checkmark-circle' : 'ellipse-outline'} color={run.distanceMeters >= MILE ? C.lime : C.muted} size={23} /></View><View style={s.metrics}><View><Label>DISTANCE</Label><Text style={s.metric}>{miles(run.distanceMeters).toFixed(2)} <Text style={s.unit}>mi</Text></Text></View><View><Label>PACE</Label><Text style={s.metric}>{pace(run.distanceMeters, run.elapsedSeconds)} <Text style={s.unit}>/mi</Text></Text></View><View><Label>TIME</Label><Text style={s.metric}>{Math.floor(run.elapsedSeconds / 60)}:{String(run.elapsedSeconds % 60).padStart(2, '0')}</Text></View></View>{!!run.note && <Text style={s.note}>“{run.note}”</Text>}{run.stravaUploadId ? <Text style={s.strava}>SENT TO STRAVA · UPLOAD #{run.stravaUploadId}</Text> : run.points.length >= 2 ? <Pressable accessibilityRole="button" onPress={() => share(run)} style={s.share}><Ionicons name="share-outline" size={17} color={C.orange} /><Text style={s.shareText}>POST THIS RUN TO STRAVA</Text></Pressable> : null}</Card>)}
  </ScrollView>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: C.bg }, content: { paddingHorizontal: 24, paddingTop: 67, paddingBottom: 40 }, summary: { backgroundColor: C.lime, borderRadius: 23, flexDirection: 'row', justifyContent: 'space-around', padding: 25, marginTop: 20, marginBottom: 32 }, total: { fontSize: 45, fontWeight: '900', letterSpacing: -2, color: C.bg, marginTop: 7 }, chapter: { color: C.lime, letterSpacing: 2, fontWeight: '900', fontSize: 11, marginBottom: 18 }, row: { flexDirection: 'row', alignItems: 'center', gap: 13 }, badge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel2 }, badgeText: { color: C.lime, fontSize: 13, fontWeight: '900' }, date: { color: C.white, fontSize: 16, fontWeight: '800' }, time: { color: C.muted, fontSize: 10, letterSpacing: 1, fontWeight: '800', marginTop: 5 }, metrics: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 23, paddingTop: 17, borderTopWidth: 1, borderColor: C.line }, metric: { fontSize: 22, color: C.white, fontWeight: '900', marginTop: 7 }, unit: { fontSize: 12, color: C.muted }, note: { color: C.white, lineHeight: 20, marginTop: 17, fontSize: 13, fontStyle: 'italic' }, strava: { color: C.orange, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 15 }, share: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 18 }, shareText: { color: C.orange, fontSize: 11, fontWeight: '900', letterSpacing: 1 }, emptyTitle: { color: C.white, fontSize: 21, fontWeight: '800', marginTop: 16 }, empty: { color: C.muted, lineHeight: 21, marginTop: 9 } });
