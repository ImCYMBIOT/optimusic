// Optimusic extension: a sleep timer. Press Alt+S to step through 15, 30, 45, 60 minutes, end of song and off.
// The music fades out over the last 10 seconds, then pauses, and the volume goes back to where it was.
const STEPS = [15, 30, 45, 60, "song", null];
const FADE = 10; // seconds
const player = () => document.getElementById("movie_player");

let step = STEPS.length - 1; // off
let deadline = 0;
let volume = null; // the volume to go back to, while fading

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

function restoreVolume() {
  if (volume !== null) player().setVolume(volume);
  volume = null;
}

function off() {
  restoreVolume();
  step = STEPS.length - 1;
}

// The player reports its position about 4 times a second while music plays, so no timer is
// needed. Media events don't bubble, but they can be caught on the way down.
document.addEventListener("timeupdate", () => {
  const p = player();
  const mode = STEPS[step];
  if (mode === null || !p || p.classList.contains("ad-showing") || p.getPlayerState() !== 1) return;
  const left = mode === "song" ? p.getDuration() - p.getCurrentTime() : (deadline - Date.now()) / 1000;
  // Pause just short of the end of the song, or the next one starts first.
  if (left <= (mode === "song" ? 0.6 : 0)) {
    p.pauseVideo();
    off();
    toast("Sleep timer: paused. Good night!");
  } else if (left < FADE) {
    if (volume === null) volume = p.getVolume();
    p.setVolume(Math.round((volume * left) / FADE));
  } else restoreVolume(); // e.g. you jumped back in the song
}, true);

document.addEventListener("pause", () => player() && restoreVolume(), true);
// Time ran out while paused: playing again means you're awake.
document.addEventListener("play", () => {
  if (typeof STEPS[step] === "number" && Date.now() >= deadline && player()) off();
}, true);

document.addEventListener("keydown", (e) => {
  const target = e.composedPath()[0];
  if (target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.code !== "KeyS" || !player()) return;
  e.preventDefault();
  restoreVolume();
  step = (step + 1) % STEPS.length;
  const mode = STEPS[step];
  if (typeof mode === "number") deadline = Date.now() + mode * 60000;
  toast(mode === null ? "Sleep timer off." : mode === "song"
    ? "Sleep timer: stops at the end of this song." : `Sleep timer: ${mode} minutes.`);
});
