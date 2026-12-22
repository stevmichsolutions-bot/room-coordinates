"use strict";
const $ = (id) => document.getElementById(id), KEY = "rooms-v1", SECONDS = 20;
/** The rooms of the PBL Unit, spelled as in PBL Hub. Another name can still be typed. */
const NAMES = [...[..."ABCDEFGHIJKL"].map((l) => `Room ${l}`), "Level 200 Lecture Room", "Level 300 Lecture Room", "GEM Lecture Room", "IT Lab"];
let rooms = [], shots = [], watch = null, timer = null;

/** Says so when the phone refuses to keep the rooms. */
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ rooms })); return true; } catch { say("This phone is not keeping the rooms. Do not use a private window. Send the file now.", "bad"); return false; } };
const say = (t, kind = "") => { $("msg").textContent = t; $("msg").className = kind; };
const level = (m) => m <= 15 ? "good" : m <= 35 ? "fair" : "bad", word = { good: "Good", fair: "Fair", bad: "Weak" };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The sure readings count most. The accuracy shown is the phone's own best one, never better. */
function middle(list) {
  const best = Math.min(...list.map((s) => s.acc)); let w = 0, lat = 0, lng = 0;
  for (const s of list) if (s.acc <= best * 2) { const k = 1 / Math.max(s.acc, 1) ** 2; w += k; lat += s.lat * k; lng += s.lng * k; }
  return { lat: +(lat / w).toFixed(7), lng: +(lng / w).toFixed(7), acc: Math.round(best * 10) / 10 };
}

function finish() { if (watch !== null) navigator.geolocation.clearWatch(watch); clearInterval(timer); watch = timer = null; }
function close() { finish(); shots = []; $("live").hidden = true; $("take").disabled = $("room").disabled = false; }
function start() {
  if (!isSecureContext || !navigator.geolocation) return say("This page must be opened from its https address.", "bad");
  finish(); shots = []; let at = 0; say("");
  $("live").hidden = false; $("take").disabled = $("room").disabled = true; $("save").hidden = true; $("bar").value = 0;
  $("acc").textContent = "Looking…"; $("acc").className = ""; $("tip").textContent = "Stand still. It saves by itself after 20 seconds.";
  watch = navigator.geolocation.watchPosition((p) => {
    shots.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
    const { acc } = middle(shots), l = level(acc);
    $("acc").textContent = `${word[l]}, within ${Math.round(acc)} metres`; $("acc").className = l;
  }, (e) => {
    if (e.code === 1) { close(); say("Allow Location for this page in the browser's settings, then try again.", "bad"); }
    else if (!shots.length) $("tip").textContent = "No position yet. Turn on Location and move near a window or door.";
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  timer = setInterval(() => {
    $("bar").value = ++at;
    if (at < SECONDS || !shots.length) return;
    if (level(middle(shots).acc) !== "bad") return save();
    finish(); $("save").hidden = false; $("take").disabled = false;
    $("tip").textContent = "This is weak. Stand by a window or door and press Take the position again.";
  }, 1000);
}

/** The same name again gets the new position. */
function save() {
  const room = $("room").value.trim(), old = rooms.find((r) => same(r.room, room));
  const one = { ...old, id: old?.id || crypto.randomUUID(), room, ...middle(shots), at: new Date().toISOString() };
  rooms = old ? rooms.map((r) => r === old ? one : r) : [...rooms, one];
  close(); draw(); if (keep()) say(`${room} is saved.`, "good");
  // "Room A" is followed by "Room B".
  const left = NAMES.filter((n) => !rooms.some((r) => same(r.room, n)));
  if (NAMES.some((n) => same(n, room))) { $("room").value = left.find((n) => NAMES.indexOf(n) > NAMES.findIndex((o) => same(o, room))) ?? left[0] ?? ""; return names(); }
  const next = /^(.*\s)([A-Ya-y]|\d{1,3})$/.exec(room), name = next && next[1] + (/\d/.test(next[2]) ? Number(next[2]) + 1 : String.fromCharCode(next[2].charCodeAt(0) + 1));
  $("room").value = name && !rooms.some((r) => same(r.room, name)) ? name : "";
}

const el = (tag, text = "", cls = "") => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const press = (text, go) => { const b = el("button", text); b.type = "button"; b.onclick = go; return b; };
function card(r) {
  const d = el("details"), s = el("summary"), row = el("div", "", "row"), box = el("div"), map = el("a", "See on the map", "btn"), l = level(r.acc);
  s.append(el("b", r.room), el("span", `${word[l]}, ${Math.round(r.acc)} m`, l));
  map.href = `https://www.google.com/maps?q=${r.lat},${r.lng}`; map.target = "_blank"; map.rel = "noreferrer";
  row.append(map, press("Take again", () => { close(); $("room").value = r.room; say(""); scrollTo(0, 0); }), press("Delete", () => {
    rooms = rooms.filter((o) => o !== r); draw(); if (keep()) say(`${r.room} is deleted. `);
    $("msg").append(press("Bring it back", () => { rooms.push(r); draw(); if (keep()) say(`${r.room} is back.`, "good"); })); $("msg").scrollIntoView({ block: "center" });
  }));
  box.append(row); d.append(s, box); return d;
}
/** The rooms that are not taken yet. A tap fills in the name. */
function names() {
  $("names").replaceChildren(...NAMES.filter((n) => !rooms.some((r) => same(r.room, n))).map((n) => { const b = press(n, () => { $("room").value = n; names(); }); b.setAttribute("aria-pressed", same($("room").value, n)); return b; }));
}
function draw() {
  names(); $("copy").hidden = !rooms.length; 
  $("count").textContent = rooms.length ? `Saved rooms (${rooms.length})` : "Saved rooms"; $("send").hidden = $("kept").hidden = !rooms.length;
  $("list").replaceChildren(...rooms.length ? [...rooms].sort((a, b) => a.room.localeCompare(b.room, "en", { numeric: true })).map(card) : [el("p", "No room yet.", "mut")]);
}

/** A typed name never becomes an Excel formula. */
const cell = (v) => { let s = String(v); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
const csv = () => "\ufeff" + [["Room", "Latitude", "Longitude", "Accuracy (metres)", "Id"], ...rooms.map((r) => [r.room, r.lat, r.lng, r.acc, r.id])].map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n";
const paper = () => { const d = new Date(), two = (n) => String(n).padStart(2, "0"); return new File([csv()], `room-coordinates-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.csv`, { type: "text/csv" }); };
async function send() {
  const f = paper();
  if (navigator.canShare?.({ files: [f] })) try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === "AbortError") return; }
  const a = el("a"), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); say("The file is in your Downloads.", "good");
}

$("room").oninput = names;
/** For pasting into the chat. A phone that does not allow copying shows the words, so they can be copied by hand. */
async function copy() {
  try { await navigator.clipboard.writeText(csv().slice(1)); $("words").hidden = true; say("Copied. Now paste it in the chat.", "good"); }
  catch { $("words").hidden = false; $("words").value = csv().slice(1); $("words").focus(); $("words").select(); say("Hold on the words below, choose Copy, then paste them in the chat."); }
  $("msg").scrollIntoView({ block: "center" });
}
$("copy").onclick = copy;
$("form").onsubmit = (e) => { e.preventDefault(); if ($("room").value.trim()) start(); };
$("save").onclick = save; $("stop").onclick = () => { close(); say(""); }; $("send").onclick = send;
try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); if (Array.isArray(v.rooms)) rooms = v.rooms;
  // The rooms taken while this page was being tried out are put aside, so the real round starts empty.
  const START = "2026-12-22T10:30:52Z", tried = rooms.filter((r) => !(r.at >= START));
  if (tried.length) { localStorage.setItem("rooms-before", JSON.stringify(tried)); rooms = rooms.filter((r) => r.at >= START); keep(); }
  localStorage.removeItem("join-v1"); if (location.hash) history.replaceState(null, "", location.pathname); } catch { say("This phone is not keeping the rooms. Do not use a private window.", "bad"); }
draw(); navigator.storage?.persist?.();
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
