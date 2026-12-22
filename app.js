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
  close(); draw(); if (keep()) say(`${room} is saved.`, "good"); pass();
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
  s.append(el("b", r.room), el("span", `${word[l]}, ${Math.round(r.acc)} m${join ? r.sent === r.at ? ", sent" : ", waiting" : ""}`, l));
  map.href = `https://www.google.com/maps?q=${r.lat},${r.lng}`; map.target = "_blank"; map.rel = "noreferrer";
  row.append(map, press("Take again", () => { close(); $("room").value = r.room; say(""); scrollTo(0, 0); }), press("Delete", () => {
    rooms = rooms.filter((o) => o !== r); draw(); if (keep()) say(`${r.room} is deleted. `);
    $("msg").append(press("Bring it back", () => { rooms.push(r); draw(); if (keep()) say(`${r.room} is back.`, "good"); })); $("msg").scrollIntoView({ block: "center" });
  }));
  box.append(row); d.append(s, box); return d;
}
/**
 * A link that ends in #k=place.key joins this phone to one laptop. Each room then goes there by itself, locked with
 * the key: the relay in between (ntfy.sh) cannot read it. Without such a link nothing leaves the phone.
 */
let join = null, busy = false, stuck = false;
try {
  const k = /^#k=([\w-]{20,})\.([\w-]{43})$/.exec(location.hash);
  if (k) { localStorage.setItem("join-v1", JSON.stringify(k.slice(1))); history.replaceState(null, "", location.pathname); }
  join = JSON.parse(localStorage.getItem("join-v1") || "null");
} catch {}
const bytes = (t) => Uint8Array.from(atob(t.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
async function pass() {
  if (!join || busy || !navigator.onLine) return;
  busy = true; let went = false;
  try {
    const key = await crypto.subtle.importKey("raw", bytes(join[1]), "AES-GCM", false, ["encrypt"]);
    for (const r of rooms.filter((r) => r.sent !== r.at)) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), at = r.at;
      const shut = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify([r.room, r.lat, r.lng, r.acc, r.id, at]))));
      const ok = (await fetch(`https://ntfy.sh/${join[0]}`, { method: "POST", signal: AbortSignal.timeout(60000), body: btoa(String.fromCharCode(...iv, ...shut)) })).ok;
      if (!ok) { stuck = true; break; }
      stuck = false;
      const now = rooms.find((o) => o.id === r.id); if (now?.at === at) { now.sent = at; went = true; keep(); }
    }
  } catch { stuck = true; } finally { busy = false; if (went || stuck) kept(); if (went) draw(); }
}
/** The rooms that are not taken yet. A tap fills in the name. */
function names() {
  $("names").replaceChildren(...NAMES.filter((n) => !rooms.some((r) => same(r.room, n))).map((n) => { const b = press(n, () => { $("room").value = n; names(); }); b.setAttribute("aria-pressed", same($("room").value, n)); return b; }));
}
/** Under the list: where the rooms are. */
function kept() {
  if (!join) return;
  const wait = rooms.filter((r) => r.sent !== r.at).length;
  $("kept").textContent = !wait ? "Every room is at the laptop. You do not need to send the file." : stuck ? `${wait} not sent yet, but safe on this phone. Turn off Wi-Fi and use mobile data. It tries again by itself.` : "Each room goes to the laptop by itself. Keep this page open.";
  $("kept").className = wait && stuck ? "bad" : "mut small";
}
function draw() {
  names(); 
  $("count").textContent = rooms.length ? `Saved rooms (${rooms.length})` : "Saved rooms"; $("send").hidden = $("kept").hidden = !rooms.length;
  kept();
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
$("form").onsubmit = (e) => { e.preventDefault(); if ($("room").value.trim()) start(); };
$("save").onclick = save; $("stop").onclick = () => { close(); say(""); }; $("send").onclick = send;
try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); if (Array.isArray(v.rooms)) rooms = v.rooms; } catch { say("This phone is not keeping the rooms. Do not use a private window.", "bad"); }
draw(); navigator.storage?.persist?.();
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
if (join) { pass(); addEventListener("online", pass); setInterval(pass, 15000); }
