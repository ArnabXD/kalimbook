/** The sound of a kalimba. Browsers keep it silent until the visitor does something on the page. */
export function kalimbaSound() {
  const audio = new AudioContext();
  const out = new GainNode(audio, { gain: 0.35 });
  const room = audio.createBuffer(2, audio.sampleRate * 2.5, audio.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = room.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.5;
  }
  out.connect(audio.destination);
  out
    .connect(new ConvolverNode(audio, { buffer: room }))
    .connect(new BiquadFilterNode(audio, { type: "lowpass", frequency: 3200 }))
    .connect(new GainNode(audio, { gain: 0.65 }))
    .connect(audio.destination);

  /** `semitone`: half steps above middle C. `pan`: -1 left to 1 right. */
  function ring(semitone: number, volume: number, pan: number) {
    const pitch = 261.63 * 2 ** (semitone / 12);
    // No two plucks of a person are equally strong.
    volume *= 0.88 + 0.24 * Math.random();
    const now = audio.currentTime;
    const side = new StereoPannerNode(audio, { pan });
    side.connect(out);
    // The thumb leaving the tine knocks on the box.
    const knock = new GainNode(audio, { gain: volume * 0.5 });
    knock.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    const box = new OscillatorNode(audio, { frequency: 150 });
    box.frequency.exponentialRampToValueAtTime(70, now + 0.06);
    box.connect(knock).connect(side);
    box.start(now);
    box.stop(now + 0.06);
    // A tine is a bar fixed at one end: its first overtone is about 6.27 times the note, and dies fast.
    for (const [ratio, level, seconds] of [[1, 1, 2.6 - semitone / 20], [2, 0.1, 0.9], [6.27, 0.1, 0.12]]) {
      const gain = new GainNode(audio, { gain: 0 });
      gain.gain.linearRampToValueAtTime(volume * level, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
      const tone = new OscillatorNode(audio, { frequency: pitch * ratio });
      tone.connect(gain).connect(side);
      tone.start(now);
      tone.stop(now + seconds);
    }
  }
  return { audio, ring };
}
