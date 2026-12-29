# Vinyl Room

A cozy illustrated room with a record player that follows what you play in
Spotify. You can pause, skip and add songs from the room, too.

You need Windows, Spotify Premium, and Node.js (the free program that runs
Vinyl Room on your computer).

## Set it up (once)

### 1. Install Node.js
Download the **LTS** version from https://nodejs.org, run it, and keep the
default choices.

### 2. Start Vinyl Room
Double-click `start.bat`. A black window opens, then your browser shows the
room. This also creates a file called `config.json`, which you need in step 4.

### 3. Create your Spotify developer app
This is free, and tells Spotify that Vinyl Room is yours.

1. Go to https://developer.spotify.com/dashboard and log in with your normal
   Spotify account. Accept the terms if asked.
2. Click **Create app**.
3. App name: `Vinyl Room`. Description: `My private display`.
4. Redirect URI: copy this exactly, then click **Add** if there is an Add button:

   `http://127.0.0.1:8000/callback`

5. If you're asked which API you plan to use, choose **Web API**.
6. Tick the box to accept the terms, then click **Save**.

### 4. Paste in your Client ID
1. On your app's page (or under its **Settings**), copy the **Client ID**, a
   long mix of letters and numbers. You don't need the client secret. Never
   share it or paste it anywhere.
2. In the Vinyl Room folder, right-click `config.json`, choose **Open with**,
   then **Notepad**.
3. Replace `PASTE_YOUR_CLIENT_ID_HERE` with your Client ID. Keep the quote marks:

   `"clientId": "your client id here"`

4. Save the file and refresh the Vinyl Room page.

### 5. Connect
Click **Connect Spotify** at the top, and agree. Vinyl Room asks to see what
is playing, control playback and play music in the browser. Spotify's page also
lists your email and account details, because its player requires them; Vinyl
Room never requests, shows or saves them. It can't see or change your playlists
or liked songs.

Connected before the playback buttons existed? Click **Allow playback controls**
once.

## Every day

- **Start:** double-click `start.bat`.
- **Desktop icon:** right-click `start.bat` and make a desktop shortcut. In the
  shortcut's **Properties**, choose **Change Icon** and pick `vinyl-room.ico`.
- **Stop:** close the black "Vinyl Room" window.
- **Second monitor:** drag the browser window there and click the **Full screen**
  corners in the control bar (or press F11). Press Esc or F11 to leave.
- **Controls:** move the mouse to the top of the screen. They fade after 3 seconds.
  Point at an icon to see its name.
- **Settings** (the gear): decorate, side by side, plain label, song title, clear
  the pile, and disconnect Spotify. Close a menu with Esc or by clicking the room.

A new album joins the pile after it has played for 3 seconds, so expect its
cover about 3 to 8 seconds after it starts. **Clear pile** keeps the album
that's playing now.

## Control the music

Move the mouse to the top for **Previous**, **Pause**, **Next** and **Up next**. These
control whichever device is playing Spotify.

**Up next** lists the coming songs. To add one, search for it and click **Add**.
Spotify doesn't let other apps remove or reorder songs, so do that in the
Spotify app.

## Play the sound here, or on a TV

Vinyl Room can play the music itself, so casting its tab to a TV sends the
picture and the sound together.

1. In Google Chrome, move the mouse to the top, click **Allow sound here** and agree. You only do this
   once. If the button already says **Play sound here**, skip this step.
2. Click **Play sound here**. Your music moves to a device called **Vinyl Room**.
3. In Chrome's menu, choose **Cast, save, and share**, then **Cast**, and pick the TV.

Choose songs in any Spotify app, but keep **Vinyl Room** as the device, not the
TV. Click the button again after refreshing the page. Vinyl Room never asks
Spotify for your email or account details, though Spotify's player requires the
permission.

**To stop using it:** click the amber speaker (**Stop sound here**). To take back the permission, remove Vinyl Room under **Manage apps** in your
Spotify account, then connect again.

## Decorate the room

Move the mouse to the top, click the gear, then **Decorate the room**.

- **Walls, curtains, wood, lampshade, mug:** pick one from the little bookcase. A small
  light marks your choice, and every color suits the lamplight.
- **Back wall:** a **Rainy window** over the city, a **Snowy window** with mountains, or
  a **Fireplace**. The slider next to the lamp changes to match: how much rain or snow
  falls, or how high the fire burns. Without rain the city's lights still come and go,
  and without flames the embers still glow. The fireplace has its own brick and wood
  colors, and the curtains are put away while it is up.
- **Right wall:** a bookcase with your pictures standing on its shelf (**Both**),
  **Pictures only** or **Bookshelf only**.
- **Big picture, small picture:** choose a photo from your computer (JPG, PNG or
  WebP). Wide photos get a wide frame, and edges that don't fit are trimmed.
- **Reset room** brings back the original look.

The room repaints itself in a few seconds, for both lamp on and lamp off. Your
photos stay in this browser on your computer and are never uploaded.

To see the demo, open http://127.0.0.1:8000/?demo=1

## Fixing problems

| What you see | What to do |
| --- | --- |
| "Almost ready: paste your Client ID" | Do step 4 again, check that the quote marks are still there, then refresh. |
| Spotify says "INVALID_CLIENT" or mentions the redirect URI | Open your app on the Spotify dashboard and check that the redirect URI is exactly `http://127.0.0.1:8000/callback`, not "localhost". Also check the Client ID. |
| "Your Spotify login has ended" | Click **Connect Spotify** again. Spotify ends every login after about 6 months. |
| "Spotify refused access" | Connect with the account that created the developer app, and check that it has Premium. |
| "Can't reach Spotify" | Check your internet. The room reconnects by itself. |
| "Spotify asked for a break" | Nothing to do. It continues by itself after the time shown. |
| "Spotify is asleep" | Press play once in the Spotify app. After that, the buttons work. |
| Music is playing but the room is still | Wait 30 seconds. If you're in a private session, turn it off in Spotify. |
| "Another program is already using port 8000" | Close the other program, or restart your computer, then try again. |
| The page won't load | Make sure the black window is open. If not, double-click `start.bat`. |

## Privacy

Vinyl Room runs only on your computer. Your login stays in your browser and
goes only to Spotify. `config.json` is never uploaded to GitHub.
**Disconnect Spotify** deletes the login. **Clear pile** removes the covers. To
remove access completely, visit https://www.spotify.com/account/apps

## Where the design departs from Spotify's guidelines

Made for private, personal use:

- The cover on the record is cropped to a circle and spins. **Plain label** turns this off.
- Covers in the pile are tilted, turned, and partly cover each other. **Side by side** turns this off.
- Covers have square corners, so none of the artwork is trimmed. Spotify suggests slightly rounded ones.
- After 5 minutes without music the whole room dims, including the covers.
- Covers and song titles link to Spotify without the wording "Open Spotify".
- Spotify's policy says not to synchronize recordings with visuals. The room
  reacts only to play, pause and album changes, and never analyzes the sound.

## For developers

- `node --test` runs the automated tests.
- `node tools/paint-room.mjs` repaints the room after a change to
  `public/js/paint.js`. The painting is made entirely from code.
- `node tools/soak.mjs memory` and `node tools/soak.mjs cpu` check long runs.
- `node tools/screenshot.mjs` checks everything in a real browser, using a
  pretend Spotify, and saves pictures in `screenshots/`.
