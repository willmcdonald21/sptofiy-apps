// Turns "what is playing" reports into changes in the scene.
// The demo uses this now, and Spotify playback will use the same path.

export const IDLE_MS = 5 * 60 * 1000;
const NO_SONG = { title: '', artist: '', url: '' };

/**
 * A report is { kind, album, title, artist, url, playing } where kind is:
 *   'track' - a song with an album
 *   'plain' - something without an album cover (podcast, local file)
 *   'ad'    - leave the room as it is
 *   'none'  - nothing is playing
 */
export function createRoom({
  pile, scene, save, loadImage,
  now = () => performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  let plainSetting = false;
  let plainItem = false;
  let playing = false;
  let song = NO_SONG;
  let version = 0;
  let idleTimer = null;

  function draw() {
    scene.showCovers(pile.covers, { plainRecord: plainSetting || plainItem });
    scene.showSong(song.title, song.artist, song.url);
  }

  // Load the new cover first, so it appears on the pile and record together.
  async function drawWhenReady() {
    const mine = ++version;
    await loadImage(pile.top?.image);
    if (mine === version) draw();
  }

  function setPlaying(value) {
    playing = value;
    scene.setPlaying(value);
    if (value) {
      clearTimer(idleTimer);
      idleTimer = null;
      scene.setIdle(false);
    } else {
      idleTimer ??= setTimer(() => scene.setIdle(true), IDLE_MS);
    }
  }

  draw();
  setPlaying(false);

  return {
    update(report) {
      setPlaying(report.playing);
      if (report.kind === 'ad' || report.kind === 'none') return;
      if (report.kind === 'plain') {
        pile.observe({ album: null, playing: report.playing, now: now() });
        plainItem = true;
        song = { title: report.title, artist: report.artist, url: report.url ?? '' };
        version++;
        draw();
        return;
      }
      const changed = pile.observe({ album: report.album, playing: report.playing, now: now() });
      if (pile.top?.id !== report.album.id) return; // still waiting its 3 seconds
      const next = { title: report.title, artist: report.artist, url: report.url ?? '' };
      const same = !changed && !plainItem && next.title === song.title && next.artist === song.artist;
      if (same) return;
      song = next;
      plainItem = false;
      if (changed) save(pile.serialize());
      drawWhenReady();
    },
    clear() {
      pile.clear({ keepCurrent: playing && !plainItem });
      if (!pile.top) song = NO_SONG;
      save(pile.serialize());
      version++;
      draw();
    },
    setPlainLabel(value) {
      if (value === plainSetting) return;
      plainSetting = value;
      drawWhenReady();
    },
  };
}

/** Wait for an image to be ready to draw. Gives up quietly after 8 seconds. */
export function loadImage(src) {
  if (!src) return Promise.resolve();
  const img = new Image();
  img.src = src;
  const limit = new Promise((done) => { setTimeout(done, 8000); });
  return Promise.race([img.decode().catch(() => {}), limit]);
}
