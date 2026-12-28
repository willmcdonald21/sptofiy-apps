// Album-pile rules. Pure logic: no page, no network, no timers.
// The caller reports what is playing and supplies the time in milliseconds.

export const MAX_COVERS = 12;
export const HOLD_MS = 3000;

/**
 * An album is { id, name, artist, image, url }.
 * A pile item is an album plus { rot, dx, dy }, fixed when it first joins.
 * `covers` runs from bottom to top, so the last one is the album playing now.
 */
export function createPile({ saved = null, random = Math.random } = {}) {
  let covers = restore(saved);
  let candidate = null; // { album, played, lastSeen, wasPlaying }

  const top = () => covers[covers.length - 1] ?? null;

  function place(album) {
    const existing = covers.find((c) => c.id === album.id);
    const position = existing ?? {
      rot: spread(random, 9),
      dx: spread(random, 16),
      dy: spread(random, 11),
    };
    const item = {
      id: album.id,
      name: album.name ?? '',
      artist: album.artist ?? '',
      image: album.image,
      url: album.url ?? '',
      rot: position.rot,
      dx: position.dx,
      dy: position.dy,
    };
    covers = [...covers.filter((c) => c.id !== album.id), item].slice(-MAX_COVERS);
  }

  return {
    get covers() { return covers; },
    get top() { return top(); },
    get waitingFor() { return candidate?.album.id ?? null; },

    /** Report what is playing. Returns true when the pile changed. */
    observe({ album, playing, now }) {
      if (!album?.id || album.id === top()?.id) {
        candidate = null;
        return false;
      }
      if (candidate?.album.id !== album.id) {
        candidate = { album, played: 0, lastSeen: now, wasPlaying: playing };
        return false;
      }
      // Count only the stretch between two reports that both said "playing".
      if (candidate.wasPlaying && playing) {
        candidate.played += Math.max(0, now - candidate.lastSeen);
      }
      candidate.lastSeen = now;
      candidate.wasPlaying = playing;
      if (!playing || candidate.played < HOLD_MS) return false;
      place(candidate.album);
      candidate = null;
      return true;
    },

    /** How long until the waiting album is due, or null if none is waiting. */
    dueIn() {
      if (!candidate?.wasPlaying) return null;
      return Math.max(0, HOLD_MS - candidate.played);
    },

    /** Empty the pile. With keepCurrent, the album on the record stays. */
    clear({ keepCurrent = false } = {}) {
      covers = keepCurrent && top() ? [top()] : [];
      candidate = null;
    },

    serialize: () => covers.map((c) => ({ ...c })),
  };
}

function spread(random, amount) {
  return Math.round((random() * 2 - 1) * amount * 10) / 10;
}

// Saved data may be damaged or from an older version, so check every item.
function restore(saved) {
  if (!Array.isArray(saved)) return [];
  const seen = new Set();
  const good = [];
  for (const c of [...saved].reverse()) {
    const valid = c && typeof c.id === 'string' && typeof c.image === 'string'
      && [c.rot, c.dx, c.dy].every(Number.isFinite);
    if (!valid || seen.has(c.id)) continue;
    seen.add(c.id);
    good.unshift({ ...c });
  }
  return good.slice(-MAX_COVERS);
}
