import { File, Paths } from "expo-file-system";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { InferenceSession, Tensor } from "onnxruntime-react-native";
import { decodeAudioData } from "react-native-audio-api";

import {
  SAMPLE_RATE,
  type Track,
  clean,
  f0Track,
  toNotes,
  toPhrases,
  toSongTab,
} from "./melody";
import { keepRecording, saveOwnSong } from "./storage";
import { titleIn } from "./tags";

// A fixed commit, so a later upload to the repo cannot change what the app runs.
const MODEL_URL =
  "https://huggingface.co/arnabxd/rmvpe-onnx/resolve/005163670388c870574052d92a83d242eb1b32dc/rmvpe_int8.onnx";
const MODEL_BYTES = 98509758;
const MODEL_MD5 = "922a7c1f1bf1a2f542974436eef1b9d8";

/** The downloaded model, fetching it the first time. */
async function getModel(onProgress: (done: number) => void): Promise<File> {
  const file = new File(Paths.document, "rmvpe_int8.onnx");
  if (file.exists && file.size === MODEL_BYTES) return file;
  // Under another name until it is whole, so a broken download is never used.
  const part = new File(Paths.document, "rmvpe_int8.onnx.part");
  onProgress(0);
  try {
    await File.downloadFileAsync(MODEL_URL, part, {
      idempotent: true,
      onProgress: ({ bytesWritten }) =>
        onProgress(Math.min(1, bytesWritten / MODEL_BYTES)),
    });
  } catch {
    throw new Error(
      "The download failed. Check your connection and free space, then try again.",
    );
  }
  if (part.size !== MODEL_BYTES || part.info({ md5: true }).md5 !== MODEL_MD5) {
    part.delete();
    throw new Error("The download was incomplete. Try again.");
  }
  await part.move(file, { overwrite: true });
  return file;
}

async function readAudio(bytes: ArrayBuffer): Promise<Float32Array> {
  try {
    const buffer = await decodeAudioData(bytes, SAMPLE_RATE);
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const channel = buffer.getChannelData(c);
      for (let i = 0; i < mono.length; i++)
        mono[i] += channel[i] / buffer.numberOfChannels;
    }
    return mono;
  } catch {
    throw new Error(
      "This file can't be read as audio. Try an MP3, M4A or WAV file.",
    );
  }
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

let working = false;
const AWAKE = "making a tab";

/** A song title from a picked file's name. */
export function titleOf(name: string): string {
  let title = name;
  try {
    title = decodeURIComponent(name);
  } catch {
    // A real % in the name, which is not an escape.
  }
  title = title.replace(/\.[^.]*$/, "").trim();
  // Android may give a document id such as "msf:62" where the name should be.
  return title && !/[:/]/.test(title) ? title : "New song";
}

/**
 * Asks for a recording and saves a tab of its singing to My songs.
 * Returns the song's app id, or null if no file was picked. Throws an Error to show.
 */
export async function transcribeSong(
  onProgress: (step: "download" | "listen", done: number) => void,
): Promise<string | null> {
  // Leaving the page does not stop the work, and two at once would run out of memory.
  if (working)
    throw new Error("Still working on the last song. Wait for it to finish.");
  working = true;
  try {
    const picked = await File.pickFileAsync();
    if (picked.canceled) return null;
    // Minutes of work: the screen stays on, or the phone may stop the app part way.
    await activateKeepAwakeAsync(AWAKE);
    onProgress("listen", 0);
    await pause();
    // As bytes: Android gives a content:// address, which the decoder cannot open as a path.
    const bytes = await picked.result
      .arrayBuffer()
      .catch(() => new ArrayBuffer(0));
    const audio = await readAudio(bytes);
    const model = await getModel((done) => onProgress("download", done));

    onProgress("listen", 0);
    const session = await InferenceSession.create(model.uri);
    let track: Track;
    try {
      track = await f0Track(
        audio,
        async (mel, frames) => {
          const output = await session.run({
            mel: new Tensor("float32", mel, [1, 128, frames]),
          });
          return output.salience.data as Float32Array;
        },
        (done) => onProgress("listen", done),
        pause,
      );
    } finally {
      await session.release();
    }

    const phrases = clean(toPhrases(toNotes(track), track.f0));
    if (!phrases.length)
      throw new Error("No singing was found. This needs a song with a singer.");
    const tab = toSongTab(phrases);
    if (!tab) throw new Error("This tune does not fit a 17-key kalimba.");
    const id = saveOwnSong({
      ...tab,
      id: `tab-${Date.now()}`,
      // The title written in the file first: Android gives no file name, only an id.
      title: titleIn(bytes) || titleOf(picked.result.name),
    });
    try {
      keepRecording(id, bytes, tab.shift);
    } catch {
      // No room for the copy: the tab still plays, without the song under it.
    }
    return id;
  } finally {
    working = false;
    await deactivateKeepAwake(AWAKE);
  }
}
