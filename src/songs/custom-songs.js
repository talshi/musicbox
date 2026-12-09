// MusicBox — personal songs: lyrics and chords the user pastes himself.
// Stored in localStorage only, never in the repo: the public site ships
// public-domain songs exclusively, and a personal library lives on the
// user's own device.

const KEY = "musicbox:custom-songs";

export function loadCustomSongs() {
  try {
    const songs = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(songs) ? songs : [];
  } catch {
    return [];
  }
}

export function saveCustomSong(song) {
  const songs = loadCustomSongs().filter((s) => s.id !== song.id);
  songs.unshift({ ...song, custom: true });
  localStorage.setItem(KEY, JSON.stringify(songs));
}

export function deleteCustomSong(id) {
  localStorage.setItem(KEY, JSON.stringify(loadCustomSongs().filter((s) => s.id !== id)));
}

/** Merge a batch of imported songs ahead of the existing ones (one write). */
export function saveCustomSongsBulk(songs) {
  const existing = loadCustomSongs();
  const have = new Set(existing.map((s) => `${s.title}||${s.artist}`));
  const fresh = songs.filter((s) => !have.has(`${s.title}||${s.artist}`));
  localStorage.setItem(KEY, JSON.stringify([...fresh.map((s) => ({ ...s, custom: true })), ...existing]));
  return fresh.length;
}
