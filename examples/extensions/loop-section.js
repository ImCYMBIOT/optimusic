// Optimusic extension: repeat part of a song. Alt+A marks the start, Alt+B the end, Alt+C stops looping.
// Inspired by Spicetify's Loopy Loop. The loop is forgotten when the song changes.
const player = () => document.getElementById("movie_player");
const songId = () => (player().getVideoData() || {}).video_id;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

let song = null;
let start = 0;
let end = null; // null until Alt+B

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

function clear() {
  song = null;
  start = 0;
  end = null;
}

function mark(which) {
  const now = player().getCurrentTime();
  if (songId() !== song) clear();
  if (which === "start") {
    song = songId();
    start = now;
    end = null;
    toast(`Loop starts at ${clock(start)}. Press Alt+B where it should end.`);
    return;
  }
  // Stop just short of the song's end, or YouTube Music moves on to the next one first.
  const stop = Math.min(now, player().getDuration() - 0.5);
  if (stop - start < 1) {
    toast("The end has to be at least a second after the start.");
    return;
  }
  song = songId();
  end = stop;
  player().seekTo(start, true);
  toast(`Looping ${clock(start)} – ${clock(end)}. Alt+C stops it.`);
}

// Media events don't bubble, but they can be caught on the way down.
document.addEventListener("timeupdate", () => {
  const p = player();
  if (song === null || !p || p.classList.contains("ad-showing")) return;
  if (songId() !== song) clear();
  else if (end !== null && p.getCurrentTime() >= end) p.seekTo(start, true);
}, true);

document.addEventListener("keydown", (e) => {
  const target = e.composedPath()[0];
  if (target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || !player()) return;
  if (e.code === "KeyA") mark("start");
  else if (e.code === "KeyB") mark("end");
  else if (e.code === "KeyC") {
    toast(song === null ? "Nothing is looping." : "Loop off.");
    clear();
  } else return;
  e.preventDefault();
});
