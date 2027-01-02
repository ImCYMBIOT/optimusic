// Optimusic extension: never hear a song again. Alt+X bins the song, Alt+Shift+X its artist, Alt+T shows the bin.
// Inspired by Spicetify's Trashbin. Binned songs are skipped when they come up. The bin is kept on
// this computer only; it doesn't change your YouTube Music account, and ads are left alone.
const KEY = "optimusic-trashbin";
const MAX_SKIPS = 20; // in a row, then pause, so a playlist of only binned songs can't skip forever
const player = () => document.getElementById("movie_player");

/** {songs: {videoId: title}, artists: [name]} */
function load() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  return { songs: (saved && saved.songs) || {}, artists: (saved && saved.artists) || [] };
}
const bin = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(bin));

function toast(text) {
  let box = document.getElementById("optimusic-toast");
  if (!box) {
    box = document.createElement("div");
    box.id = "optimusic-toast";
    box.setAttribute("role", "status");
    box.style.cssText = "position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:2147483001;" +
      "background:#282828;color:#fff;padding:12px 18px;border-radius:8px;font:14px Roboto,system-ui,sans-serif;" +
      "box-shadow:0 6px 24px rgba(0,0,0,.5);pointer-events:none";
    document.body.append(box);
  }
  box.textContent = text;
  box.hidden = false;
  clearTimeout(box.timer);
  box.timer = setTimeout(() => (box.hidden = true), 3000);
}

let skips = 0;
let handled = null; // the binned song we already acted on: {id, at, paused}

function pause(id, message) {
  player().pauseVideo();
  handled = { id, at: Date.now(), paused: true };
  skips = 0;
  toast(message);
}

function check() {
  const p = player();
  if (!p || !p.getVideoData || p.classList.contains("ad-showing")) return;
  const { video_id: id, title, author } = p.getVideoData() || {};
  if (!id) return;
  if (!Object.hasOwn(bin.songs, id) && !bin.artists.includes(author)) {
    skips = 0;
    handled = null;
    return;
  }
  if (handled && handled.id === id) {
    // Still here: there was no next song. (Pressing play after that plays it anyway.)
    if (!handled.paused && Date.now() - handled.at > 3000) pause(id, "This song is in the bin. Paused, as nothing is next.");
    return;
  }
  if (skips >= MAX_SKIPS) {
    pause(id, `Paused after skipping ${MAX_SKIPS} binned songs in a row.`);
    return;
  }
  skips++;
  handled = { id, at: Date.now(), paused: false };
  toast(`Skipped ${title || "a binned song"}. Alt+T shows the bin.`);
  p.nextVideo();
}

function add(kind) {
  const p = player();
  if (p.classList.contains("ad-showing")) return;
  const { video_id: id, title, author } = p.getVideoData() || {};
  if (kind === "song" && id) bin.songs[id] = author ? `${title} – ${author}` : title;
  else if (kind === "artist" && author && !bin.artists.includes(author)) bin.artists.push(author);
  else return;
  save();
  check();
}

// ---- The bin (Alt+T) ----
const style = document.createElement("style");
style.textContent = `
  #obin { background: #212121; color: #fff; border: 1px solid #3a3a3a; border-radius: 12px; padding: 20px;
    width: min(460px, 90vw); max-height: 70vh; box-sizing: border-box; font: 14px Roboto, system-ui, sans-serif; }
  #obin::backdrop { background: rgba(0,0,0,.6); }
  #obin h2 { margin: 0 0 12px; font-size: 18px; }
  #obin .row { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid #333; }
  #obin .row span { flex: 1; overflow-wrap: anywhere; }
  #obin button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 99px; background: #3a3a3a; }
  #obin button:hover { background: #4a4a4a; }
  #obin button:focus-visible { outline: 2px solid #fff; }
  #obin .close { margin-top: 14px; }
`;
document.head.append(style);
const dialog = document.createElement("dialog");
dialog.id = "obin";
document.body.append(dialog);

function button(text, onClick) {
  const b = document.createElement("button");
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}
function row(text, restore) {
  const div = document.createElement("div");
  div.className = "row";
  const label = document.createElement("span");
  label.textContent = text;
  div.append(label, button("Restore", () => {
    restore();
    save();
    render();
  }));
  return div;
}
function render() {
  const heading = document.createElement("h2");
  heading.textContent = "Trashbin";
  const rows = [
    ...bin.artists.map((name) => row(`Everything by ${name}`, () => bin.artists.splice(bin.artists.indexOf(name), 1))),
    ...Object.entries(bin.songs).map(([id, name]) => row(name || id, () => delete bin.songs[id])),
  ];
  const close = button("Close", () => dialog.close());
  close.className = "close";
  dialog.replaceChildren(heading, ...(rows.length ? rows : ["Empty. Alt+X bins the song that's playing."]),
    document.createElement("br"), close);
}

// Media events don't bubble, but they can be caught on the way down.
for (const event of ["loadedmetadata", "playing", "timeupdate"]) document.addEventListener(event, check, true);

document.addEventListener("keydown", (e) => {
  const target = e.composedPath()[0];
  if (target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
  if (!e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  if (e.code === "KeyX" && player()) add(e.shiftKey ? "artist" : "song");
  else if (e.code === "KeyT" && !e.shiftKey) {
    if (dialog.open) dialog.close();
    else {
      render();
      dialog.showModal();
    }
  } else return;
  e.preventDefault();
});
