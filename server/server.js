import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import { translateText } from "./translator.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());

const clientDir = path.join(__dirname, "../client");
app.use(express.static(clientDir));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const roomState = new Map();
const users = new Map();

function getRoomPeers(roomId) {
  const set = roomState.get(roomId);
  return set ? Array.from(set) : [];
}

io.on("connection", (socket) => {
  socket.on("room:join", ({ roomId, name, writeLang, readLang }, ack) => {
    if (!roomId || !name || !writeLang || !readLang) return ack?.({ ok: false, error: "Datos incompletos" });
    const current = getRoomPeers(roomId);
    if (current.length >= 2) return ack?.({ ok: false, error: "Sala llena (máx. 2)" });
    users.set(socket.id, { name, roomId, writeLang, readLang });
    socket.join(roomId);
    if (!roomState.has(roomId)) roomState.set(roomId, new Set());
    roomState.get(roomId).add(socket.id);
    socket.to(roomId).emit("system", { text: `${name} se unió` });
    ack?.({ ok: true, peers: getRoomPeers(roomId).length });
  });

  socket.on("profile:update", ({ writeLang, readLang }, ack) => {
    const u = users.get(socket.id);
    if (!u) return ack?.({ ok: false, error: "No en sala" });
    if (writeLang) u.writeLang = writeLang;
    if (readLang) u.readLang = readLang;
    users.set(socket.id, u);
    ack?.({ ok: true, profile: u });
  });

  socket.on("chat:send", async ({ text }, ack) => {
    const me = users.get(socket.id);
    if (!me) return ack?.({ ok: false, error: "No en sala" });
    const trimmed = (text || "").trim();
    if (!trimmed) return ack?.({ ok: false, error: "Vacío" });
    const ts = Date.now();
    io.to(socket.id).emit("chat:message", { from: me.name, originalText: trimmed, translatedText: trimmed, src: me.writeLang, dst: me.writeLang, ts, self: true });
    const peers = getRoomPeers(me.roomId).filter(id => id !== socket.id);
    await Promise.all(peers.map(async (peerId) => {
      const peer = users.get(peerId);
      if (!peer) return;
      const r = await translateText(trimmed, me.writeLang, peer.readLang);
      io.to(peerId).emit("chat:message", { from: me.name, originalText: trimmed, translatedText: r.translated, src: me.writeLang, dst: peer.readLang, ts, self: false, provider: r.provider, translatedOk: r.ok });
    }));
    ack?.({ ok: true });
  });

  socket.on("disconnect", () => {
    const u = users.get(socket.id);
    if (u) {
      users.delete(socket.id);
      const set = roomState.get(u.roomId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) roomState.delete(u.roomId);
      }
      socket.to(u.roomId).emit("system", { text: `${u.name} salió` });
    }
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {});
