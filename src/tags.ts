const ascii = (b: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...b.subarray(at, at + length));

function utf8(b: Uint8Array): string {
  try {
    return decodeURIComponent(
      Array.from(b, (x) => "%" + x.toString(16).padStart(2, "0")).join(""),
    );
  } catch {
    return "";
  }
}

function utf16(b: Uint8Array, big: boolean): string {
  let text = "";
  for (let i = 0; i + 1 < b.length; i += 2)
    text += String.fromCharCode(big ? (b[i] << 8) | b[i + 1] : b[i] | (b[i + 1] << 8));
  return text;
}

/** The text of an ID3 frame: its first byte says how the rest is written. */
function id3Text(b: Uint8Array): string {
  const rest = b.subarray(1);
  if (b[0] === 0) return String.fromCharCode(...rest);
  if (b[0] === 3) return utf8(rest);
  if (b[0] === 2) return utf16(rest, true);
  // With a mark in front that says which byte comes first.
  return utf16(rest.subarray(2), rest[0] === 0xfe);
}

/**
 * The song's title as written inside an MP3 (ID3v2) or M4A file, or "" if it has none.
 * shortcut: an ID3 tag with an extended header or unsynchronisation is not read, both rare;
 * read them if titles go missing from files that show one elsewhere.
 */
export function titleIn(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes);
  let title = "";
  if (ascii(b, 0, 3) === "ID3" && !(b[5] & 0xc0)) {
    const old = b[3] === 2;
    const [name, head] = old ? ["TT2", 6] : ["TIT2", 10];
    const end = Math.min(b.length, 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]));
    for (let at = 10; at + head <= end && b[at]; ) {
      const s = at + name.length;
      const size = old
        ? (b[s] << 16) | (b[s + 1] << 8) | b[s + 2]
        : b[3] === 4
          ? (b[s] << 21) | (b[s + 1] << 14) | (b[s + 2] << 7) | b[s + 3]
          : ((b[s] << 24) | (b[s + 1] << 16) | (b[s + 2] << 8) | b[s + 3]) >>> 0;
      if (ascii(b, at, name.length) === name) {
        title = id3Text(b.subarray(at + head, Math.min(end, at + head + size)));
        break;
      }
      at += head + size;
    }
  } else if (ascii(b, 4, 4) === "ftyp") {
    // The title is in a box named ©nam, with its text in a "data" box inside.
    for (let at = b.indexOf(0xa9); at >= 0; at = b.indexOf(0xa9, at + 1)) {
      if (ascii(b, at + 1, 3) !== "nam" || ascii(b, at + 8, 4) !== "data") continue;
      const size = ((b[at + 4] << 24) | (b[at + 5] << 16) | (b[at + 6] << 8) | b[at + 7]) >>> 0;
      title = utf8(b.subarray(at + 20, Math.min(b.length, at + 4 + size)));
      break;
    }
  }
  // Tags are often padded with zero bytes.
  return title.replace(/\0+$/, "").trim();
}
