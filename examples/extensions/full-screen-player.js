// Optimusic extension: a full-screen player with big cover art. Press Alt+F to open it, Esc to close.
// Inspired by Spicetify's Full App Display.
const player = () => document.getElementById("movie_player");
const SVG = "http://www.w3.org/2000/svg";

const style = document.createElement("style");
style.textContent = `
  #ofs { position: fixed; inset: 0; z-index: 2147483000; background: #0b0b0b; color: #fff; overflow: hidden;
    display: flex; align-items: center; justify-content: center; gap: 6vw; padding: 6vh 6vw; box-sizing: border-box;
    font-family: Roboto, system-ui, sans-serif; }
  #ofs[hidden] { display: none; }
  #ofs .bg { position: absolute; inset: -80px; background-size: cover; background-position: center;
    filter: blur(60px) brightness(.4); }
  #ofs .cover { position: relative; width: min(42vw, 72vh); aspect-ratio: 1; object-fit: cover; border-radius: 14px;
    box-shadow: 0 24px 80px rgba(0,0,0,.55); }
  #ofs .side { position: relative; width: min(40vw, 620px); min-width: 0; }
  #ofs .title { font-size: clamp(24px, 3.6vw, 60px); font-weight: 700; line-height: 1.15; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
  #ofs .artist { font-size: clamp(16px, 1.7vw, 28px); opacity: .75; margin: 14px 0 32px; }
  #ofs input { width: 100%; margin: 0; accent-color: #fff; cursor: pointer; }
  #ofs .times { display: flex; justify-content: space-between; font-size: 13px; opacity: .7; margin-top: 6px;
    font-variant-numeric: tabular-nums; }
  #ofs .buttons { display: flex; gap: 12px; margin-top: 22px; }
  #ofs button { all: unset; cursor: pointer; width: 52px; height: 52px; border-radius: 50%; display: flex;
    align-items: center; justify-content: center; }
  #ofs button:hover { background: rgba(255,255,255,.14); }
  #ofs button:focus-visible { outline: 2px solid #fff; }
  #ofs .close { position: absolute; top: 18px; right: 18px; }
  @media (max-width: 720px) {
    #ofs { flex-direction: column; gap: 4vh; }
    #ofs .cover { width: min(70vw, 42vh); }
    #ofs .side { width: 84vw; }
    #ofs .artist { margin: 6px 0 16px; }
  }
`;
document.head.append(style);

// YouTube Music blocks innerHTML, so everything is built with DOM calls.
function el(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}
function button(label, path, onClick, className = "") {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "30");
  svg.setAttribute("fill", "currentColor");
  const shape = document.createElementNS(SVG, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  const b = el("button", className, svg);
  b.title = label;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
}

const PLAY = "M8 5v14l11-7z";
const PAUSE = "M6 5h4v14H6zM14 5h4v14h-4z";
const bg = el("div", "bg");
const cover = el("img", "cover");
cover.alt = "";
const title = el("div", "title");
const artist = el("div", "artist");
const seek = el("input", "");
seek.type = "range";
seek.min = 0;
seek.step = "any";
seek.setAttribute("aria-label", "Position in song");
const elapsed = el("span", "");
const total = el("span", "");
const toggle = button("Play / pause", PLAY, () => (playing() ? player().pauseVideo() : player().playVideo()));
const view = el("div", "", bg, cover,
  el("div", "side", title, artist, seek, el("div", "times", elapsed, total),
    el("div", "buttons",
      button("Previous", "M6 6h2v12H6zM9.5 12l8.5 6V6z", () => player().previousVideo()),
      toggle,
      button("Next", "M6 18l8.5-6L6 6zM16 6h2v12h-2z", () => player().nextVideo()))),
  button("Close (Esc)", "M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z",
    () => close(), "close"));
view.id = "ofs";
view.hidden = true;
view.setAttribute("role", "dialog");
view.setAttribute("aria-label", "Full-screen player");
document.body.append(view);

const playing = () => player().getPlayerState() === 1;
const clock = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const pad = (n) => String(n).padStart(2, "0");
  return s >= 3600
    ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
    : `${Math.floor(s / 60)}:${pad(s % 60)}`;
};

let dragging = false;
seek.addEventListener("input", () => {
  dragging = true;
  elapsed.textContent = clock(Number(seek.value));
});
seek.addEventListener("change", () => {
  dragging = false;
  player().seekTo(Number(seek.value), true);
});

let shownArt = "";
function update() {
  if (view.hidden || !player()) return;
  const song = navigator.mediaSession && navigator.mediaSession.metadata;
  title.textContent = (song && song.title) || "Nothing playing";
  artist.textContent = (song && song.artist) || "";
  const images = (song && song.artwork) || [];
  // Google's image server makes covers in any size; ask for a bigger one.
  const art = images.length ? images[images.length - 1].src.replace(/=w\d+-h\d+/, "=w1200-h1200") : "";
  if (art !== shownArt) {
    shownArt = art;
    cover.style.visibility = art ? "visible" : "hidden";
    if (art) cover.src = art;
    bg.style.backgroundImage = art ? `url(${JSON.stringify(art)})` : "none";
  }
  const duration = player().getDuration() || 0;
  total.textContent = clock(duration);
  if (!dragging) {
    seek.max = duration || 1;
    seek.value = player().getCurrentTime() || 0;
    elapsed.textContent = clock(player().getCurrentTime());
  }
  toggle.querySelector("path").setAttribute("d", playing() ? PAUSE : PLAY);
}

function open() {
  view.hidden = false;
  dragging = false;
  update();
  // Fills the window either way; real full screen is a bonus where the webview allows it.
  if (view.requestFullscreen) view.requestFullscreen().catch(() => {});
}
function close() {
  view.hidden = true;
  if (document.fullscreenElement === view) document.exitFullscreen().catch(() => {});
}

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) view.hidden = true;
});
// Media events don't bubble, but they can be caught on the way down.
for (const event of ["timeupdate", "play", "playing", "pause", "loadedmetadata"])
  document.addEventListener(event, update, true);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !view.hidden) {
    e.preventDefault();
    e.stopPropagation();
    close();
    return;
  }
  const target = e.composedPath()[0];
  const typing = target.isContentEditable || (/^(INPUT|TEXTAREA)$/.test(target.tagName) && target !== seek);
  if (typing || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== "KeyF" || e.repeat) return;
  e.preventDefault();
  view.hidden ? open() : close();
}, true);
