// Invite-only sign-in for OmniPlay (Masked Group). Talks to /api/auth, kept in OmniPlay's own database.
// © Masked Group 2026. All rights reserved.
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export type Account = { id: string; username: string };
// The web build talks to its own site; the phone app talks to the live one.
const BASE = Platform.OS === 'web' ? '' : 'https://omniplay-gamma.vercel.app';

export async function authCall(name: 'me' | 'signin' | 'join' | 'signout', body: object = {}) {
  const r = await fetch(`${BASE}/api/auth?call=${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That did not work. Try again.');
  return j;
}
export const whoAmI = (): Promise<Account | null> => authCall('me').then((j) => j.user ?? null, () => null);

export function SignInGate({ onIn }: { onIn: (a: Account) => void }) {
  const [mode, setMode] = useState<'signin' | 'join'>('signin');
  const [code, setCode] = useState(''), [username, setUsername] = useState(''), [password, setPassword] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async () => {
    setErr(''); setBusy(true);
    try { onIn((await authCall(mode, mode === 'join' ? { code, username, password } : { username, password })).user); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const tab = (m: 'signin' | 'join', label: string) => (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: mode === m }} style={[s.tab, mode === m && s.tabOn]} onPress={() => { setMode(m); setErr(''); }}>
      <Text style={[s.tabText, mode === m && s.tabTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.h1} accessibilityRole="header">OmniPlay</Text>
        <Text style={s.line}>Sign in to play. New accounts need an invite code.</Text>
        <View style={s.tabs}>{tab('signin', 'Sign in')}{tab('join', 'I have an invite')}</View>
        {mode === 'join' && <><Text style={s.label}>Invite code</Text><TextInput style={s.input} value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} accessibilityLabel="Invite code" /></>}
        <Text style={s.label}>Name</Text>
        <TextInput style={s.input} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" accessibilityLabel="Name" />
        {mode === 'join' && <Text style={s.hint}>3 to 32 letters, numbers, dots, dashes or underscores.</Text>}
        <Text style={s.label}>Password</Text>
        <TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'join' ? 'new-password' : 'current-password'} accessibilityLabel="Password" onSubmitEditing={submit} />
        {mode === 'join' && <Text style={s.hint}>At least 10 characters. A few random words work well.</Text>}
        {!!err && <Text style={s.err} accessibilityRole="alert">{err}</Text>}
        <TouchableOpacity accessibilityRole="button" style={[s.go, busy && { opacity: 0.6 }]} disabled={busy} onPress={submit}>
          <Text style={s.goText}>{busy ? 'One moment…' : mode === 'join' ? 'Create my account' : 'Sign in'}</Text>
        </TouchableOpacity>
        <Text style={s.foot}>© Masked Group 2026. All rights reserved.</Text>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#0A0B10' },
  card: { width: '100%', maxWidth: 420, padding: 24, borderRadius: 22, backgroundColor: '#14161F', borderWidth: 1, borderColor: '#262938' },
  h1: { color: '#fff', fontSize: 30, fontWeight: '800', marginBottom: 6 },
  line: { color: '#A7ABBE', fontSize: 15, marginBottom: 18 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: '#0E1017', marginBottom: 16 },
  tab: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#262938' }, tabText: { color: '#A7ABBE', fontWeight: '600' }, tabTextOn: { color: '#fff' },
  label: { color: '#E6E8F0', fontWeight: '600', marginTop: 10, marginBottom: 6 },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: '#3A3E52', color: '#fff', fontSize: 16, backgroundColor: '#0E1017' },
  hint: { color: '#8A8EA2', fontSize: 13, marginTop: 4 },
  err: { marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: '#4A1A10', color: '#FFD9CF', fontWeight: '600' },
  go: { marginTop: 18, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00F59B' },
  goText: { color: '#06140F', fontWeight: '800', fontSize: 16 },
  foot: { marginTop: 16, textAlign: 'center', color: '#6E7286', fontSize: 12 },
});
