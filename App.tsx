import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { Tab } from './scripts/convert';
import data from './songs.json';

type Song = Tab & { id: number; title: string; url: string };
const songs = data as Song[];

const FILTERS = {
  'No tuning': (s: Song) => !s.skipped && !s.tuning.length,
  'Tune 1–2': (s: Song) => !s.skipped && s.tuning.length > 0,
  'Skips notes': (s: Song) => s.skipped > 0,
};
type Filter = keyof typeof FILTERS;

const needs = (s: Song) =>
  [
    s.tuning.length ? `Tune ${s.tuning.join(', ')}` : 'No tuning',
    s.skipped && `${s.skipped} unplayable note${s.skipped > 1 ? 's' : ''}, marked ×`,
  ].filter(Boolean).join(' · ');

export default function App() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('No tuning');
  const [song, setSong] = useState<Song | null>(null);

  const q = query.trim().toLowerCase();
  // Searches lyrics and credits too, so film and singer names work.
  const found = songs.filter(
    (s) => FILTERS[filter](s) && (s.title.toLowerCase().includes(q) || s.lines.some((l) => l.text.toLowerCase().includes(q))),
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <TextInput
          style={styles.search}
          placeholder="Song, film, singer or lyrics"
          placeholderTextColor="#666"
          accessibilityLabel="Search songs"
          autoCorrect={false}
          value={query}
          onChangeText={setQuery}
        />
        <View style={styles.filters}>
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <Pressable
              key={f}
              accessibilityRole="button"
              accessibilityState={{ selected: f === filter }}
              style={[styles.chip, f === filter && styles.chipOn]}
              onPress={() => setFilter(f)}>
              <Text style={f === filter && styles.chipOnText}>{f}</Text>
            </Pressable>
          ))}
        </View>
        <FlatList
          data={found}
          keyExtractor={(s) => String(s.id)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.row}>No songs here. Try another filter.</Text>}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" style={styles.row} onPress={() => setSong(item)}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.muted}>{needs(item)}</Text>
            </Pressable>
          )}
        />
      </SafeAreaView>

      <Modal visible={!!song} animationType="slide" onRequestClose={() => setSong(null)}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.screen}>
            <Pressable accessibilityRole="button" style={styles.row} onPress={() => setSong(null)}>
              <Text style={styles.link}>‹ Songs</Text>
            </Pressable>
            {song && (
              <ScrollView contentContainerStyle={styles.song}>
                <Text style={styles.heading}>{song.title}</Text>
                <Text style={styles.needs}>{needs(song)}</Text>
                {song.lines.map((l, i) => (
                  <Text key={i} style={l.notes ? styles.notes : styles.lyric}>
                    {l.text}
                    {l.suspect && <Text style={styles.warn}>  ⚠ check octave by ear</Text>}
                  </Text>
                ))}
                <Text accessibilityRole="link" style={styles.link} onPress={() => Linking.openURL(song.url)}>
                  Original sargam
                </Text>
              </ScrollView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  search: { margin: 16, marginBottom: 8, padding: 12, fontSize: 16, color: '#000', borderWidth: 1, borderColor: '#999', borderRadius: 8 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#eee' },
  chipOn: { backgroundColor: '#7a3e00' },
  chipOnText: { color: '#fff' },
  row: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontSize: 17 },
  muted: { color: '#555' },
  song: { padding: 16, paddingTop: 0 },
  heading: { fontSize: 24, fontWeight: '600' },
  needs: { marginVertical: 8, padding: 10, borderRadius: 8, backgroundColor: '#fff3e0' },
  lyric: { marginTop: 8, color: '#555' },
  notes: { fontSize: 20, fontWeight: '600' },
  warn: { fontSize: 13, fontWeight: '400', color: '#a00' },
  link: { fontSize: 17, color: '#7a3e00', paddingVertical: 8 },
});
