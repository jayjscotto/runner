import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, router } from 'expo-router';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action, Card, Label, SectionHeader, Stat } from '../components/ui';
import { C } from '../lib/theme';
import { elapsed, finishRun, getActive, miles, pace, pauseRun, recordLocations, Run, startRun, TRACK_TASK } from '../lib/runs';

const clock = (seconds: number) => `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
export default function RunScreen() {
  const [run, setRun] = useState<Run | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [trackingMode, setTrackingMode] = useState<'background' | 'foreground' | null>(null);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const mounted = useRef(true);
  const refresh = useCallback(async () => { const active = await getActive(); if (mounted.current) { setRun(active); if (active) setSeconds(elapsed(active)); } }, []);
  useEffect(() => { const timer = setInterval(refresh, 1000); return () => clearInterval(timer); }, [refresh]);
  const resumeTracking = useCallback(async () => {
    try {
      if (await Location.hasStartedLocationUpdatesAsync(TRACK_TASK)) { setTrackingMode('background'); return; }
      if (watcher.current) return;
      const foreground = await Location.getForegroundPermissionsAsync();
      if (!foreground.granted) return;
      const background = await Location.getBackgroundPermissionsAsync();
      if (background.granted) {
        await Location.startLocationUpdatesAsync(TRACK_TASK, { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, showsBackgroundLocationIndicator: true, foregroundService: { notificationTitle: 'Day One is tracking your run', notificationBody: 'Keep moving. Your miles are being recorded.', notificationColor: C.lime } });
        setTrackingMode('background');
      } else {
        watcher.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5 }, async fix => { await recordLocations([fix]); await refresh(); });
        setTrackingMode('foreground');
      }
    } catch (error) { Alert.alert('Tracking unavailable', error instanceof Error ? error.message : 'Try enabling location in Settings.'); }
  }, [refresh]);
  useFocusEffect(useCallback(() => { mounted.current = true; refresh().then(async () => { if (await getActive() && !watcher.current) await resumeTracking(); }); return () => { mounted.current = false; }; }, [refresh, resumeTracking]));
  async function begin() {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { Alert.alert('Location needed', 'Allow precise location to measure distance and pace.'); return; }
      let backgroundGranted = false;
      try { backgroundGranted = (await Location.requestBackgroundPermissionsAsync()).granted; } catch { /* Expo Go cannot request background access; use foreground GPS. */ }
      if (!backgroundGranted) Alert.alert('Keep Day One open', 'Background location was not granted. Tracking will pause while the app is closed or your phone is locked. Enable Always location to track with the screen off.');
      await Notifications.requestPermissionsAsync();
      await startRun(); await refresh(); await resumeTracking();
    } catch (error) { Alert.alert('Could not start run', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function togglePause() { if (!run) return; await pauseRun(!run.pausedAt); await refresh(); }
  async function finish() {
    if (!run) return;
    const finishedAt = Date.now();
    const elapsedAtFinish = elapsed(run, finishedAt);
    setBusy(true);
    try {
      if (!run.pausedAt) {
        try {
          const fix = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.BestForNavigation }), new Promise<null>(resolve => setTimeout(() => resolve(null), 10000))]);
          if (fix && fix.timestamp <= finishedAt) await recordLocations([fix]);
        } catch { /* Save the run even if a final GPS fix is unavailable. */ }
      }
      if (await Location.hasStartedLocationUpdatesAsync(TRACK_TASK)) await Location.stopLocationUpdatesAsync(TRACK_TASK);
      watcher.current?.remove(); watcher.current = null; setTrackingMode(null);
      await finishRun(note, finishedAt, elapsedAtFinish); setNote(''); await refresh(); router.push('/history');
    } catch (error) { Alert.alert('Could not save run', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  const speed = run && run.points.length > 1 ? (() => { const points = run.points; const last = points[points.length - 1]; const previous = points[Math.max(0, points.length - 5)]; const duration = (last.timestamp - previous.timestamp) / 1000; if (!duration || run.pausedAt) return '0.0'; const distance = points.slice(-5).reduce((sum, point, i, list) => i ? sum + Math.hypot((point.latitude - list[i-1].latitude) * 111195, (point.longitude - list[i-1].longitude) * 111195 * Math.cos(point.latitude * Math.PI / 180)) : sum, 0); return (distance / duration * 2.23694).toFixed(1); })() : '0.0';
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <SectionHeader eyebrow="EVERY STEP COUNTS" title={run ? 'In the zone.' : 'Let’s move.'} right={<Ionicons name="radio-button-on" color={C.lime} size={25} />} />
    {!run ? <><View style={s.ready}><View style={s.ring3}><View style={s.ring2}><View style={s.ring1}><Ionicons name="footsteps" size={43} color={C.bg} /></View></View></View></View><Text style={s.centerTitle}>YOUR MILE{ '\n' }STARTS HERE.</Text><Text style={s.centerSub}>Lace up, head out, and show up for yourself. We’ll handle the numbers.</Text><Action title={busy ? 'GETTING READY...' : 'START TRACKING'} icon="arrow-forward" onPress={begin} disabled={busy} /><Text style={s.hint}>GPS + mile alerts · No account required</Text></> : <>
      <Card style={{ marginTop: 10, alignItems: 'center', paddingVertical: 34 }}><Label color={C.lime}>{run.pausedAt ? 'PAUSED' : trackingMode === 'foreground' ? 'LIVE · KEEP APP OPEN' : 'LIVE GPS TRACKING'}</Label><Text style={s.bigDistance}>{miles(run.distanceMeters).toFixed(2)}</Text><Text style={s.bigUnit}>MILES</Text><View style={s.goalTrack}><View style={[s.goalFill, { width: `${Math.min(100, miles(run.distanceMeters) * 100)}%` }]} /></View><Text style={s.goalText}>{run.distanceMeters >= 1609.344 ? 'DAILY MILE COMPLETE!' : `${Math.max(0, 1 - miles(run.distanceMeters)).toFixed(2)} MI TO YOUR DAILY GOAL`}</Text></Card>
      <View style={s.stats}><Stat label="DURATION" value={clock(seconds)} /><Stat label="PACE / MI" value={pace(run.distanceMeters, seconds)} /></View>
      <View style={s.stats}><Stat label="SPEED" value={speed} unit="MPH" /><Stat label="GPS POINTS" value={String(run.points.length)} /></View>
      <Card style={{ marginTop: 25 }}><Label>LAST GPS FIX</Label><Text style={s.coords}>{run.points.length ? `${run.points[run.points.length - 1].latitude.toFixed(5)}, ${run.points[run.points.length - 1].longitude.toFixed(5)}` : 'Finding your location...'}</Text><Text style={s.tip}>Distance and pace update as you move. Mile alerts appear when notifications are allowed.</Text></Card>
      <View style={{ height: 20 }} /><Action title={run.pausedAt ? 'RESUME RUN' : 'PAUSE RUN'} icon={run.pausedAt ? 'play' : 'pause'} onPress={togglePause} disabled={busy} secondary />
      <Text style={s.noteLabel}>HOW DID IT FEEL? <Text style={{ color: C.muted }}>OPTIONAL</Text></Text><TextInput style={s.note} placeholder="A little note to future you..." placeholderTextColor={C.muted} multiline value={note} onChangeText={setNote} maxLength={500} accessibilityLabel="Run journal note" />
      <Action title="FINISH & SAVE RUN" icon="checkmark" onPress={finish} disabled={busy} />
      <Text style={s.hint}>Runs under 1 mile are saved, but don’t count toward the streak.</Text>
    </>}
  </ScrollView></KeyboardAvoidingView>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: C.bg }, content: { paddingHorizontal: 24, paddingTop: 67, paddingBottom: 35 }, ready: { height: 278, alignItems: 'center', justifyContent: 'center', marginTop: 28 }, ring3: { width: 270, height: 270, borderRadius: 135, borderColor: C.line, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, ring2: { width: 212, height: 212, borderRadius: 106, borderColor: '#536043', borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, ring1: { width: 150, height: 150, borderRadius: 75, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' }, centerTitle: { color: C.white, fontSize: 40, fontWeight: '900', letterSpacing: -1.6, textAlign: 'center', lineHeight: 42, marginTop: 21 }, centerSub: { color: C.muted, fontSize: 15, textAlign: 'center', lineHeight: 23, marginTop: 15, marginBottom: 33 }, hint: { color: C.muted, textAlign: 'center', fontSize: 11, marginTop: 17 }, bigDistance: { color: C.white, fontSize: 104, fontWeight: '900', letterSpacing: -6, marginTop: 17 }, bigUnit: { color: C.lime, fontWeight: '900', letterSpacing: 4, marginTop: -9 }, goalTrack: { width: '100%', height: 6, backgroundColor: C.line, borderRadius: 3, marginTop: 30 }, goalFill: { height: 6, backgroundColor: C.lime, borderRadius: 3 }, goalText: { color: C.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.6, marginTop: 13 }, stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 23, borderBottomWidth: 1, borderColor: C.line }, coords: { color: C.white, fontSize: 16, fontWeight: '700', marginTop: 12 }, tip: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 11 }, noteLabel: { color: C.lime, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginTop: 28, marginBottom: 12 }, note: { minHeight: 83, color: C.white, textAlignVertical: 'top', backgroundColor: C.panel, padding: 16, borderRadius: 15, marginBottom: 15, fontSize: 14 } });
