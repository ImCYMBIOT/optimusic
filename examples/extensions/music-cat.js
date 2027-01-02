// Optimusic extension: a cat that bobs along while music plays and naps when it's paused. Tap it to set the beat.
// Inspired by the Cat Jam extensions for Spicetify. Click the cat in time with the song (three
// taps or more) and it keeps that tempo until you tap again.
const SVG = "http://www.w3.org/2000/svg";
const player = () => document.getElementById("movie_player");

const style = document.createElement("style");
style.textContent = `
  #ocat { all: unset; position: fixed; right: 20px; bottom: 84px; z-index: 1000; width: 84px; height: 84px; cursor: pointer; }
  #ocat:focus-visible { outline: 2px solid #fff; border-radius: 12px; }
  #ocat svg { width: 100%; height: 100%; overflow: visible; }
  #ocat .head { transform-origin: 50px 70px; }
  #ocat .tail { transform-origin: 74px 88px; }
  #ocat .open, #ocat.on .shut, #ocat.on .zzz { display: none; }
  #ocat.on .open { display: inline; }
  #ocat.on .head { animation: ocat-head var(--beat, .55s) ease-in-out infinite; }
  #ocat.on .tail { animation: ocat-tail calc(var(--beat, .55s) * 2) ease-in-out infinite; }
  @keyframes ocat-head { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(7px) scaleY(.95); } }
  @keyframes ocat-tail { 0%, 100% { transform: rotate(-10deg); } 50% { transform: rotate(14deg); } }
  @media (prefers-reduced-motion: reduce) { #ocat.on .head, #ocat.on .tail { animation: none; } }
`;
document.head.append(style);

function shape(tag, attributes, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
const line = (d, className = "") =>
  shape("path", { d, class: className, fill: "none", stroke: "#2b2320", "stroke-width": 2.5, "stroke-linecap": "round" });
const FUR = "#f2a65a";

const cat = document.createElement("button");
cat.id = "ocat";
cat.title = "Tap me to the beat";
cat.setAttribute("aria-label", "Music cat: tap to set the beat");
cat.append(shape("svg", { viewBox: "0 0 100 100" },
  shape("path", { class: "tail", d: "M72 90 Q96 88 90 64", fill: "none", stroke: FUR, "stroke-width": 8, "stroke-linecap": "round" }),
  shape("ellipse", { cx: 50, cy: 82, rx: 28, ry: 18, fill: FUR }),
  shape("ellipse", { cx: 50, cy: 87, rx: 15, ry: 12, fill: "#fff3e2" }),
  shape("g", { class: "head" },
    shape("path", { d: "M24 40 L24 12 L44 26 Z M76 40 L76 12 L56 26 Z", fill: FUR, stroke: FUR, "stroke-width": 4, "stroke-linejoin": "round" }),
    shape("path", { d: "M29 30 L29 20 L37 26 Z M71 30 L71 20 L63 26 Z", fill: "#ffc9c0" }),
    shape("ellipse", { cx: 50, cy: 46, rx: 31, ry: 26, fill: FUR }),
    shape("ellipse", { cx: 50, cy: 56, rx: 13, ry: 9, fill: "#fff3e2" }),
    shape("g", { class: "open", fill: "#2b2320" },
      shape("circle", { cx: 37, cy: 44, r: 4.5 }), shape("circle", { cx: 63, cy: 44, r: 4.5 })),
    line("M32 45 Q37 49 42 45 M58 45 Q63 49 68 45", "shut"),
    shape("path", { d: "M47 51 h6 l-3 4 z", fill: "#e2736b" }),
    line("M50 55 Q46 60 42 57 M50 55 Q54 60 58 57"))));
const zzz = shape("text", { class: "zzz", x: 78, y: 18, fill: "#fff", "font-size": 18, "font-weight": 700 });
zzz.textContent = "z";
cat.firstChild.append(zzz);
document.body.append(cat);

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
