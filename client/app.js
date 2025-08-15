const $ = s => document.querySelector(s);

const join = $("#join");
const joinForm = $("#joinForm");
const joinBtn = $("#joinBtn");
const writeLang = $("#writeLang");
const readLang  = $("#readLang");

const chat = $("#chat");
const roomTitle = $("#roomTitle");
const meInfo = $("#meInfo");
const writeLangLive = $("#writeLangLive");
const readLangLive  = $("#readLangLive");
const savePrefs = $("#savePrefs");

const messages = $("#messages");
const sendForm = $("#sendForm");
const msgInput = $("#msgInput");

const LANGS = [
  ["es","Español"], ["en","English"], ["ru","Русский"],
  ["fr","Français"], ["de","Deutsch"], ["it","Italiano"], ["pt","Português"]
];

function fillSelect(sel, value){
  sel.innerHTML = LANGS.map(([v,l]) => `<option value="${v}">${l} (${v})</option>`).join("");
  if (value) sel.value = value;
}
fillSelect(writeLang,"es");
fillSelect(readLang,"en");

let socket = null;
let profile = { name:"", roomId:"", writeLang:"es", readLang:"en" };

function pushSystem(text){
  const li = document.createElement("li");
  li.className = "msg system";
  li.innerHTML = `<div>${esc(text)}</div><div class="meta">Sistema • ${now()}</div>`;
  messages.appendChild(li); li.scrollIntoView({behavior:"smooth", block:"end"});
}
function pushMessage(m){
  const li = document.createElement("li");
  li.className = `msg ${m.self ? "self":"other"}`;
  const prov = m.provider ? ` • ${m.provider}${m.translatedOk === false ? " (falló, original)" : ""}` : "";
  li.innerHTML = `
    <div>${esc(m.translatedText)}</div>
    <div class="meta">${m.self ? "Tú" : esc(m.from)} • ${esc(m.src)}→${esc(m.dst)} • ${new Date(m.ts).toLocaleTimeString()}${prov}</div>
    ${!m.self && m.translatedText !== m.originalText ? `<div class="meta">Original: ${esc(m.originalText)}</div>` : ""}
  `;
  messages.appendChild(li); li.scrollIntoView({behavior:"smooth", block:"end"});
}
function esc(s){return (s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}
function now(){return new Date().toLocaleTimeString()}

joinForm.addEventListener("submit", (e) => { e.preventDefault(); });

joinBtn.addEventListener("click", () => {
  profile = {
    name: $("#name").value.trim(),
    roomId: $("#room").value.trim(),
    writeLang: writeLang.value,
    readLang: readLang.value
  };
  if (!profile.name || !profile.roomId) { alert("Nombre y Sala son obligatorios"); return; }

  socket = io(window.location.origin, { transports: ["websocket"], upgrade: false });
  wireSocket();

  socket.emit("room:join", profile, (resp) => {
    if (!resp?.ok) { pushSystem(`Error al entrar: ${resp?.error || "desconocido"}`); alert(resp?.error || "No se pudo entrar"); return; }
    roomTitle.textContent = `Sala: ${profile.roomId}`;
    meInfo.textContent = `${profile.name} • escribes en ${profile.writeLang} • lees en ${profile.readLang}`;
    fillSelect(writeLangLive, profile.writeLang);
    fillSelect(readLangLive, profile.readLang);
    join.classList.add("hidden");
    chat.classList.remove("hidden");
    pushSystem(`Conectado. Personas en sala: ${resp.peers}`);
  });
});

function wireSocket(){
  socket.on("connect", () => pushSystem(`Conectado con id ${socket.id}`));
  socket.on("connect_error", (err) => { pushSystem(`Error de conexión: ${err.message}`); });
  socket.on("system", (msg) => pushSystem(msg.text || "evento"));
  socket.on("chat:message", (msg) => pushMessage(msg));
  socket.on("disconnect", () => pushSystem("Desconectado."));
}

savePrefs.addEventListener("click", () => {
  const w = writeLangLive.value;
  const r = readLangLive.value;
  socket.emit("profile:update", { writeLang: w, readLang: r }, (resp) => {
    if (resp?.ok) {
      profile = resp.profile;
      meInfo.textContent = `${profile.name} • escribes en ${profile.writeLang} • lees en ${profile.readLang}`;
      pushSystem("Preferencias guardadas.");
    } else {
      pushSystem(resp?.error || "Error guardando preferencias");
    }
  });
});

sendForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = msgInput.value.trim();
  if (!text) return;
  socket.emit("chat:send", { text }, (resp) => {
    if (!resp?.ok) pushSystem(resp?.error || "No se envió");
  });
  msgInput.value = "";
  msgInput.focus();
});
