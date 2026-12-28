// Demo mode: six made-up albums and buttons to play with them.

const make = (id, name, artist, songs) => ({ id: `demo-${id}`, name, artist, songs, image: `/covers/${id}.svg`, url: '' });

export const ALBUMS = [
  make('paper-moons', 'Paper Moons', 'The Lanternists', ['Fold Along the Light', 'Tidewater', 'Half Past Blue']),
  make('orange-hours', 'Orange Hours', 'Mara Quill', ['Porchlight', 'Slow Citrus', 'Last Bus Home']),
  make('greenhouse', 'Greenhouse', 'Fern & Co.', ['Condensation', 'Leaf by Leaf', 'Glass Weather']),
  make('slow-harbor', 'Slow Harbor', 'Otis Vane', ['Rope and Salt', 'Harbor Lights', 'Drift']),
  make('night-laundry', 'Night Laundry', 'Coin Op', ['Warm Cycle', 'Lost Sock Waltz', 'Tumble']),
  make('static-bloom', 'Static Bloom', 'Violet Relay', ['Petal Noise', 'Soft Signal', 'Channel Three']),
];

export function createDemo({ room, pile, say, doc = document }) {
  const $ = (id) => doc.getElementById(id);
  let album = ALBUMS.find((a) => a.id === pile.top?.id) ?? ALBUMS[0];
  let song = 0;
  let playing = true;
  let timer = 0;

  function report() {
    clearTimeout(timer);
    room.update({ kind: 'track', album, title: album.songs[song], artist: album.artist, playing });
    const due = pile.dueIn();
    if (due !== null) timer = setTimeout(report, due + 20);
  }

  function start(next) {
    album = next;
    song = 0;
    playing = true;
    $('demo-pause').textContent = 'Pause';
    report();
    if (pile.waitingFor) say(`“${album.name}” joins the pile after 3 seconds`);
  }

  $('demo-controls').hidden = false;
  $('demo-song').onclick = () => { song = (song + 1) % album.songs.length; report(); };
  $('demo-album').onclick = () => {
    const from = ALBUMS.indexOf(album);
    const order = ALBUMS.map((_, i) => ALBUMS[(from + 1 + i) % ALBUMS.length]);
    const unused = order.find((a) => a !== album && !pile.covers.some((c) => c.id === a.id));
    start(unused ?? order[0]);
  };
  $('demo-return').onclick = () => {
    const older = pile.covers.filter((c) => c.id !== album.id && c.id !== pile.top.id);
    if (!older.length) { say('Play a few albums first'); return; }
    const pick = older[Math.floor(Math.random() * older.length)];
    start(ALBUMS.find((a) => a.id === pick.id));
  };
  $('demo-pause').onclick = () => {
    playing = !playing;
    $('demo-pause').textContent = playing ? 'Pause' : 'Play';
    report();
  };
  report();
}
