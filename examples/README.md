# Extensions and themes

## Extensions in this folder

| Extension | What it does | Keys |
|---|---|---|
| [`full-screen-player.js`](extensions/full-screen-player.js) | Big cover art, title and controls over the whole window | **Alt+F** opens it, **Esc** closes it |
| [`loop-section.js`](extensions/loop-section.js) | Repeats part of a song | **Alt+A** start, **Alt+B** end, **Alt+C** stop |
| [`trashbin.js`](extensions/trashbin.js) | Skips songs and artists you never want to hear | **Alt+X** bin the song, **Alt+Shift+X** the artist, **Alt+T** see and restore |
| [`sleep-timer.js`](extensions/sleep-timer.js) | Fades out and pauses after 15–60 minutes or at the end of the song | **Alt+S** steps through the choices |
| [`music-cat.js`](extensions/music-cat.js) | A white cat that vibes while music plays and naps when it's paused | Click it to the beat to set its tempo. Right-click to use your own GIF (such as the vibing cat meme), **Shift**+right-click to go back |
| [`volume-scroll.js`](extensions/volume-scroll.js) | Changes the volume with the mouse wheel over the player bar | |

On a Mac, **Alt** is **Option**. The first three and the cat are inspired by popular
[Spicetify](https://github.com/spicetify/cli) extensions, but written from scratch for Optimusic.

**To install one:** download the file, open **Themes & extensions** (**Ctrl+,**) → **Extensions** →
**Open extensions folder**, put it there, and switch it on.

## Make your own

An extension is one `.js` file that runs in the YouTube Music page after it loads. This is a
complete one:

```js
// Optimusic extension: press Alt+R to start the song over.
document.addEventListener("keydown", (e) => {
  if (e.altKey && e.code === "KeyR") document.getElementById("movie_player").seekTo(0, true);
});
```

Copy it into the extensions folder, switch it on, and reload the page after each change.

- **Description:** the first line's comment, up to 160 characters, is shown in the window.
- **Player:** `document.getElementById("movie_player")` has `playVideo()`, `pauseVideo()`,
  `nextVideo()`, `previousVideo()`, `seekTo(seconds, true)`, `getCurrentTime()`, `getDuration()`,
  `getVolume()`, `setVolume(0–100)`, `getPlayerState()` (1 is playing) and `getVideoData()`
  (`video_id`, `title`, `author`).
- **Current song:** `navigator.mediaSession.metadata` has the title, artist, album and cover.
- **Events:** listen on `document` with `true` as the third argument, for example
  `document.addEventListener("timeupdate", fn, true)`. That keeps working if the page replaces its
  `<video>`, and needs no polling.
- **Building elements:** use `document.createElement` and `textContent`. YouTube Music blocks
  `innerHTML`.
- **Ads:** leave them alone. While one plays, `movie_player` has the class `ad-showing`.
- **Lasts longer:** the player and media events rarely change; YouTube Music's page layout does.
- **Spicetify extensions don't run as they are**, because they use Spotify's `Spicetify` API. The
  idea can be rebuilt with the player above. If you reuse someone's code, follow its license.

## Share it

1. Put it in a public GitHub repository with a license, and add the topic **`optimusic-extension`**
   (or **`optimusic-theme`**) so people can
   [find it](https://github.com/topics/optimusic-extension).
2. [Open an issue](https://github.com/ImCYMBIOT/optimusic/issues/new?template=extension.yml) with the
   link. The same form takes ideas if you'd rather someone else built it.

To add one to this folder instead, open a pull request. It should be readable, do one thing, have no
dependencies, and contact no other websites.

Extensions run while you're signed in to Google, so only install ones you trust. Being listed under
the topic doesn't mean anyone has checked the code.
