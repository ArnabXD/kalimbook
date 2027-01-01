import { type Song, parseLibrary } from '../library';
import { type Kalimba, type KeyCount, standardLongest } from '../songs';

const notes = (text: string) => ({ text, notes: true });

/** Public domain tunes and made-up words, so no real library is needed here. */
export const FILE = {
  name: 'Test songs',
  songs: [
    {
      id: 'twinkle', title: 'Twinkle Star (Night Album)', url: 'https://example.com/twinkle',
      lines: [{ text: 'Singer' }, { text: 'Nobody Known' }, { text: 'Little star up high' }, notes('1° 1° 5° 5° | 6° 6° 5° (x2)'), notes('4° 4° 3° 3° | 2° 2° 1°…')],
    },
    { id: 2, title: 'Ode', lines: [{ text: 'twinkle star in a lyric' }, notes('3 3 4 5 | 5 4 3 2 x2'), notes('1 1 2 3 .. 3 2 2')] },
    { id: 'high', title: 'High Steps', lines: [notes('3 4 5 6 | 7 1° 7 6')] },
    { id: 'fifths', title: 'Fifth Steps', lines: [notes('5 6 7 1° | 2° 3° 2° 5')] },
    { id: 'tuned', title: 'Bent Tune', tuning: ['4°: F → F♯', '7°: B → B♭'], lines: [notes('1° 2° 4° 7° 5° {6°}×3')] },
  ],
};

export const songs: Song[] = parseLibrary(JSON.stringify(FILE)).songs;

export const kalimba = (keyCount: KeyCount, change: Partial<Kalimba> = {}): Kalimba =>
  ({ keyCount, longest: standardLongest(keyCount), tineOne: 0, ...change });
