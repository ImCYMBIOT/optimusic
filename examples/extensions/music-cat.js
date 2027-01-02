// Optimusic extension: a cat that vibes while music plays and naps when it's paused. Right-click it to use your own GIF.
// Inspired by the vibing cat meme and the Cat Jam extensions for Spicetify.
// - Click the cat in time with the song (three taps or more) and it keeps that tempo.
// - Right-click it to pick a GIF, WebP or PNG from your computer, such as the meme itself. The
//   picture stays on this computer. Shift + right-click brings the drawn cat back.
const SVG = "http://www.w3.org/2000/svg";
const player = () => document.getElementById("movie_player");

const style = document.createElement("style");
style.textContent = `
  #ocat { all: unset; position: fixed; right: 20px; bottom: 84px; z-index: 1000; width: 110px; height: 110px; cursor: pointer; }
  #ocat:focus-visible { outline: 2px solid #fff; border-radius: 12px; }
  #ocat > * { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: bottom; }
  #ocat svg { overflow: visible; }
  #ocat .head { transform-origin: 50px 76px; }
  #ocat .half, #ocat.on .shut, #ocat.on .zzz { display: none; }
  #ocat.on .half { display: inline; }
  #ocat.on .head { animation: ocat-vibe calc(var(--beat, .5s) * 2) ease-in-out infinite; }
  #ocat.own svg, #ocat:not(.own) img, #ocat:not(.own) canvas, #ocat.on canvas, #ocat:not(.on) img { display: none; }
  /* One nod per beat, leaning to one side and then the other */
  @keyframes ocat-vibe {
    0%, 100% { transform: translate(-5px, -3px) rotate(-9deg); }
    25% { transform: translate(0, 7px) scaleY(.94); }
    50% { transform: translate(5px, -3px) rotate(9deg); }
    75% { transform: translate(0, 7px) scaleY(.94); }
  }
  @media (prefers-reduced-motion: reduce) { #ocat.on .head { animation: none; } }
`;
document.head.append(style);

function shape(tag, attributes, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
const INK = "#3b3533";
const FUR = "#f7f4ef";
const SHADE = "#ddd6cd";
const PINK = "#f0aaa6";
const line = (d, className = "", width = 2) =>
  shape("path", { d, class: className, fill: "none", stroke: INK, "stroke-width": width, "stroke-linecap": "round" });

const cat = document.createElement("button");
cat.id = "ocat";
cat.title = "Click to the beat. Right-click to use your own GIF.";
cat.setAttribute("aria-label", "Music cat: click to set the beat");
const zzz = shape("text", { class: "zzz", x: 82, y: 16, fill: "#fff", "font-size": 16, "font-weight": 700 });
zzz.textContent = "z";
const own = document.createElement("img"); // your GIF, and its first frame for when music is paused
own.alt = "";
const still = document.createElement("canvas");
cat.append(shape("svg", { viewBox: "0 0 100 100" },
  // Chest and shoulders; the head moves, the body stays put
  shape("path", { d: "M20 100 Q22 66 50 64 Q78 66 80 100 Z", fill: FUR }),
  shape("path", { d: "M36 76 Q50 88 64 76 Q60 96 50 100 Q40 96 36 76 Z", fill: SHADE, opacity: 0.55 }),
  shape("g", { class: "head" },
    shape("path", { d: "M23 40 L21 8 L43 22 Z M77 40 L79 8 L57 22 Z", fill: FUR, stroke: FUR, "stroke-width": 4, "stroke-linejoin": "round" }),
    shape("path", { d: "M27 30 L26 15 L37 23 Z M73 30 L74 15 L63 23 Z", fill: PINK }),
    shape("path", { d: "M50 17 C70 17 81 30 81 46 C81 62 67 74 50 74 C33 74 19 62 19 46 C19 30 30 17 50 17 Z", fill: FUR }),
    shape("ellipse", { cx: 42.5, cy: 59, rx: 10, ry: 8, fill: "#fff" }),
    shape("ellipse", { cx: 57.5, cy: 59, rx: 10, ry: 8, fill: "#fff" }),
    // Blissful, half-closed eyes
    shape("g", { class: "half" },
      shape("path", { d: "M28 44 H44 Q42 51 36 51 Q30 51 28 44 Z M56 44 H72 Q70 51 64 51 Q58 51 56 44 Z", fill: "#b9c77a" }),
      shape("path", { d: "M33 44 H39 Q39 51 36 51 Q33 51 33 44 Z M61 44 H67 Q67 51 64 51 Q61 51 61 44 Z", fill: INK }),
      line("M27 44 Q36 41 45 44 M55 44 Q64 41 73 44", "", 2.6)),
    line("M28 45 Q36 51 44 45 M56 45 Q64 51 72 45", "shut", 2.6),
    shape("path", { d: "M46.5 54 H53.5 L50 58 Z", fill: PINK, stroke: PINK, "stroke-width": 1.5, "stroke-linejoin": "round" }),
    line("M50 58 V61 Q46 66 41 63 M50 61 Q54 66 59 63"),
    line("M30 57 L13 54 M30 61 L14 63 M70 57 L87 54 M70 61 L86 63", "", 0.9)),
  zzz), own, still);
document.body.append(cat);

// ---- Nod while music plays ----
const refresh = () => {
  const p = player();
  cat.classList.toggle("on", Boolean(p && p.getPlayerState && p.getPlayerState() === 1));
};
// Media events don't bubble, but they can be caught on the way down.
for (const event of ["playing", "pause", "ended", "emptied"]) document.addEventListener(event, refresh, true);
document.addEventListener("timeupdate", () => cat.classList.contains("on") || refresh(), true);
refresh();

let taps = [];
cat.addEventListener("click", () => {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 1500) taps = [];
  taps = [...taps, now].slice(-8);
  if (taps.length < 3) return;
  const beat = (now - taps[0]) / (taps.length - 1);
  cat.style.setProperty("--beat", `${Math.max(250, Math.round(beat))}ms`);
});

// ---- Your own picture, kept in this browser profile's IndexedDB ----
function store(mode, action) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("optimusic-music-cat", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("files");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction("files", mode);
      const request = action(tx.objectStore("files"));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

/** Shows the picture; fails, leaving the current cat alone, if it isn't one. */
async function show(file) {
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const first = new Image();
  first.src = url;
  await first.decode();
  still.width = first.naturalWidth;
  still.height = first.naturalHeight;
  still.getContext("2d").drawImage(first, 0, 0);
  own.src = url;
  cat.classList.add("own");
}

const picker = document.createElement("input");
picker.type = "file";
picker.accept = "image/gif,image/webp,image/png";
picker.addEventListener("change", async () => {
  const file = picker.files[0];
  picker.value = "";
  if (!file) return;
  try {
    await show(file);
    await store("readwrite", (files) => files.put(file, "cat"));
  } catch (error) {
    console.error("[Music cat] Couldn't use that picture", error);
  }
});
cat.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!e.shiftKey) return picker.click();
  cat.classList.remove("own");
  store("readwrite", (files) => files.delete("cat")).catch(() => {});
});
store("readonly", (files) => files.get("cat")).then((file) => file && show(file)).catch(() => {});
