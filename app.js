"use strict";
const $ = (id) => document.getElementById(id), KEY = "rooms-v1", SECONDS = 20;
const HEAD = ["Room", "Building", "Floor", "Latitude", "Longitude", "Accuracy (metres)", "Readings", "Taken at", "Note", "Google Maps", "Id"];
let rooms = [], shots = [], watch = null, timer = null, redo = null, gone = null;

const read = () => { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return { rooms: Array.isArray(v.rooms) ? v.rooms : [], building: v.building || "", floor: v.floor || "Ground" }; };
/** Returns false, and says so, when the phone refuses to keep the rooms. */
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ rooms, building: $("building").value.trim(), floor: $("floor").value })); return true; } catch { say("This phone is not keeping the rooms. Do not use a private window. Download the file now.", "bad"); return false; } };
const say = (t, kind = "") => { $("msg").textContent = t; $("msg").className = kind; };
const level = (m) => m <= 15 ? "good" : m <= 35 ? "fair" : "bad";
const word = { good: "Good", fair: "Fair", bad: "Weak" };
const maps = (r) => `https://www.google.com/maps?q=${r.lat},${r.lng}`;

/** Metres between two positions. */
function apart(a, b) {
  const k = Math.PI / 180, x = Math.sin((b.lat - a.lat) * k / 2) ** 2 + Math.cos(a.lat * k) * Math.cos(b.lat * k) * Math.sin((b.lng - a.lng) * k / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
}
/** The sure readings count most. The accuracy shown is the phone's own best one, never better. */
function middle(list) {
  const best = Math.min(...list.map((s) => s.acc)), use = list.filter((s) => s.acc <= best * 2);
  let w = 0, lat = 0, lng = 0;
  for (const s of use) { const k = 1 / Math.max(s.acc, 1) ** 2; w += k; lat += s.lat * k; lng += s.lng * k; }
  return { lat: +(lat / w).toFixed(7), lng: +(lng / w).toFixed(7), acc: Math.round(best * 10) / 10, n: use.length };
}

function finish() { if (watch !== null) navigator.geolocation.clearWatch(watch); clearInterval(timer); watch = timer = null; }
function close() { finish(); shots = []; $("live").hidden = true; $("take").disabled = false; }
function start() {
  if (!isSecureContext || !navigator.geolocation) return say("This page must be opened from its https address before it can see the position.", "bad");
  finish(); shots = []; let at = 0;
  say(""); $("live").hidden = false; $("take").disabled = true; $("save").disabled = true; $("bar").value = 0;
  $("acc").textContent = "Looking…"; $("acc").className = ""; $("tip").textContent = "Stand still and hold the phone up.";
  $("live").scrollIntoView({ block: "center" });
  watch = navigator.geolocation.watchPosition((p) => {
    shots.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
    const m = middle(shots), l = level(m.acc);
    $("acc").textContent = `${word[l]}, within ${Math.round(m.acc)} metres`; $("acc").className = l; $("save").disabled = false;
  }, (e) => {
    if (e.code === 1) { close(); say("The phone did not allow it. Allow Location for this page in the browser's settings, then try again.", "bad"); }
    else if (!shots.length) $("tip").textContent = "No position yet. Turn on Location and Wi-Fi, and move near a window or door.";
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  timer = setInterval(() => {
    $("bar").value = ++at;
    if (at < SECONDS || !shots.length) return;
    finish(); $("take").disabled = false;
    $("tip").textContent = level(middle(shots).acc) === "bad" ? "This is weak. Stand by a window or door and take it again, or save it with a note." : "Ready. Press Save this room.";
  }, 1000);
}

function save() {
  if (!shots.length || !$("form").reportValidity()) return;
  const typed = { room: $("room").value.trim(), building: $("building").value.trim(), floor: $("floor").value, note: $("note").value.trim() };
  if (!typed.room) return say("Type the room name.", "bad");
  const same = rooms.find((r) => r.id !== redo && r.room.toLowerCase() === typed.room.toLowerCase() && r.building.toLowerCase() === typed.building.toLowerCase() && r.floor === typed.floor);
  if (same) return say(`${same.room} is already saved. Change the name, or open it in the list and press Take again.`, "bad");
  const one = { id: redo || crypto.randomUUID(), ...typed, ...middle(shots), at: new Date().toISOString() };
  rooms = redo ? rooms.map((r) => r.id === redo ? one : r) : [...rooms, one];
  const kept = keep(); clear(); draw();
  if (kept) say(`${one.room} is saved.`, "good");
}
function clear() { close(); redo = null; $("again").hidden = true; $("room").value = $("note").value = ""; }

const el = (tag, text = "", cls = "") => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const press = (text, go) => { const b = el("button", text); b.type = "button"; b.onclick = go; return b; };
function card(r) {
  const d = el("details"), s = el("summary"), box = el("div"), row = el("div", "", "row"), l = level(r.acc), link = el("a", "Open in Google Maps", "btn");
  s.append(el("b", r.room), el("span", `${word[l]}, ${Math.round(r.acc)} m`, l));
  const near = rooms.filter((o) => o.id !== r.id).map((o) => [apart(r, o), o]).sort((a, b) => a[0] - b[0])[0];
  box.append(el("p", `${r.lat}, ${r.lng}`, "num"), el("p", `${r.floor} floor. Taken ${new Date(r.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.${r.note ? ` ${r.note}` : ""}`.replace("Outside floor", "Outside").replace("Basement floor", "Basement"), "small"));
  if (near) box.append(el("p", `Nearest saved room: ${near[1].room}, ${Math.round(near[0])} metres away.`, "small mut"));
  link.href = maps(r); link.target = "_blank"; link.rel = "noreferrer";
  row.append(link, press("Take again", () => { close(); redo = r.id; for (const k of ["room", "building", "floor", "note"]) $(k).value = r[k]; $("again").textContent = `Taking ${r.room} again. The new position replaces the old one.`; $("again").hidden = false; say(""); scrollTo(0, 0); }),
    press("Change the name", () => { const box2 = el("form"), i = el("input"), b = el("button", "Save the name"); i.value = r.room; i.required = true; i.maxLength = 80; i.setAttribute("aria-label", "Room name"); box2.className = "row"; box2.append(i, b); box2.onsubmit = (e) => { e.preventDefault(); if (!i.value.trim()) return; r.room = i.value.trim(); if (keep()) say("The name is changed.", "good"); draw(); }; row.replaceWith(box2); i.focus(); }),
    press("Delete", () => { gone = r; rooms = rooms.filter((o) => o.id !== r.id); if (redo === r.id) clear(); if (keep()) say(`${r.room} is deleted. `); $("msg").append(press("Bring it back", () => { rooms.push(gone); if (keep()) say(`${gone.room} is back.`, "good"); draw(); })); draw(); $("msg").scrollIntoView({ block: "center" }); }));
  box.append(row); d.append(s, box); return d;
}
function draw() {
  const q = $("find").value.trim().toLowerCase(), by = new Map(), order = (a, b) => a.localeCompare(b, "en", { numeric: true });
  $("count").textContent = rooms.length ? `Saved rooms (${rooms.length})` : "Saved rooms"; $("find").hidden = rooms.length < 6;
  for (const b of document.querySelectorAll(".need")) b.disabled = !rooms.length;
  for (const r of [...rooms].sort((a, b) => order(a.building, b.building) || order(a.room, b.room))) if (`${r.room} ${r.building} ${r.floor} ${r.note}`.toLowerCase().includes(q)) by.set(r.building, [...(by.get(r.building) || []), r]);
  $("list").replaceChildren(...[...by].flatMap(([b, list]) => [el("h3", b || "No building given"), ...list.map(card)]));
  if (!by.size) $("list").append(el("p", rooms.length ? "No room has that name." : "No room yet. The first one you save shows here.", "mut"));
  $("buildings").replaceChildren(...[...new Set(rooms.map((r) => r.building).filter(Boolean))].map((b) => { const o = el("option"); o.value = b; return o; }));
}

/** A typed value never becomes an Excel formula. */
const cell = (v) => { let s = String(v ?? ""); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
const csv = () => "\ufeff" + [HEAD, ...rooms.map((r) => [r.room, r.building, r.floor, r.lat, r.lng, r.acc, r.n, r.at, r.note, maps(r), r.id])].map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n";
const paper = () => { const d = new Date(), two = (n) => String(n).padStart(2, "0"); return new File([csv()], `room-coordinates-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.csv`, { type: "text/csv" }); };
function download() { const f = paper(), a = el("a"), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); say("The file is in your phone's Downloads.", "good"); }
async function send() {
  const f = paper();
  if (!navigator.canShare?.({ files: [f] })) return download();
  try { await navigator.share({ files: [f], title: "Room coordinates" }); } catch (e) { if (e.name !== "AbortError") download(); }
}
function lines(text) {
  const out = [[""]]; let q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i], l = out.at(-1);
    if (q) { if (c !== '"') l[l.length - 1] += c; else if (text[i + 1] === '"') { l[l.length - 1] += c; i++; } else q = false; }
    else if (c === '"') q = true; else if (c === ",") l.push(""); else if (c === "\n") out.push([""]); else if (c !== "\r") l[l.length - 1] += c; }
  return out.filter((l) => l.length > 1);
}
async function back(e) {
  const f = e.target.files[0]; if (!f) return;
  const [head, ...body] = lines((await f.text()).replace(/^\ufeff/, "")); e.target.value = "";
  if (!head || HEAD.some((h, i) => head[i] !== h)) return say("That is not a file from this page.", "bad");
  let added = 0, bad = 0; const plain = (s) => s.replace(/^'(?=[=+\-@])/, "");
  for (const l of body) {
    const r = { id: l[10], room: plain(l[0]), building: plain(l[1]), floor: l[2], lat: Number(l[3]), lng: Number(l[4]), acc: Number(l[5]), n: Number(l[6]), at: l[7], note: plain(l[8]) };
    if (!r.id || !r.room || !l[3] || !l[4] || !(Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180 && r.acc >= 0) || isNaN(Date.parse(r.at))) { bad++; continue; }
    if (!rooms.some((o) => o.id === r.id)) { rooms.push(r); added++; }
  }
  if (keep()) say(`${added} ${added === 1 ? "room" : "rooms"} added.${bad ? ` ${bad} could not be read.` : ""}`, bad ? "fair" : "good"); draw();
}

$("form").onsubmit = (e) => { e.preventDefault(); start(); };
$("save").onclick = save; $("stop").onclick = () => { close(); say(""); }; $("send").onclick = send; $("down").onclick = download; $("file").onchange = back; $("find").oninput = draw;
$("building").onchange = $("floor").onchange = keep;
try { const v = read(); rooms = v.rooms; $("building").value = v.building; $("floor").value = v.floor; } catch { say("This phone is not keeping the rooms. Do not use a private window.", "bad"); }
draw(); navigator.storage?.persist?.();
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
