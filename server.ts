import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ClassroomRoomStore,
  sanitizeRoomCode,
  type RoomPublicState,
} from './src/server/roomStore';
import { QuizRoomStore, type QuizRoomPublicState } from './src/server/quizRoomStore';
import {
  RaceTournamentStore,
  type RaceAttackEvent,
  type RaceTournamentPublicState,
} from './src/server/raceTournamentStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

type ChannelKind = 'adventure' | 'quiz' | 'race';

interface SocketSession {
  kind: ChannelKind | null;
  roomCode: string | null;
  participantId: string | null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const adventureStore = new ClassroomRoomStore();
  const quizStore = new QuizRoomStore();
  const raceStore = new RaceTournamentStore();

  const channelSockets = new Map<string, Set<WebSocket>>();
  const socketSessions = new WeakMap<WebSocket, SocketSession>();

  const channelKey = (kind: ChannelKind, code: string) => `${kind}:${code}`;

  const getAllReservedCodes = (): Set<string> => {
    const reserved = new Set<string>();
    for (const c of quizStore.getCodes()) reserved.add(c);
    for (const c of raceStore.getCodes()) reserved.add(c);
    return reserved;
  };

  const sendJson = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcast = (kind: ChannelKind, code: string, payload: unknown) => {
    const sockets = channelSockets.get(channelKey(kind, code));
    if (!sockets) return;
    const message = JSON.stringify(payload);
    for (const client of sockets) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  const broadcastAdventure = (room: RoomPublicState, eventType: string) => {
    broadcast('adventure', room.code, { type: eventType, room });
  };

  const broadcastQuiz = (room: QuizRoomPublicState, eventType = 'quiz:state') => {
    broadcast('quiz', room.code, { type: eventType, room });
  };

  const broadcastRace = (
    room: RaceTournamentPublicState,
    eventType = 'race:state',
    event?: RaceAttackEvent
  ) => {
    broadcast('race', room.code, event ? { type: eventType, room, event } : { type: eventType, room });
  };

  const detachSocket = (ws: WebSocket) => {
    const session = socketSessions.get(ws);
    if (!session || !session.kind || !session.roomCode || !session.participantId) return;

    const { kind, roomCode, participantId } = session;
    session.kind = null;
    session.roomCode = null;
    session.participantId = null;

    const key = channelKey(kind, roomCode);
    const bucket = channelSockets.get(key);
    if (bucket) {
      bucket.delete(ws);
      if (bucket.size === 0) {
        channelSockets.delete(key);
      }
    }

    if (kind === 'adventure') {
      const updated = adventureStore.setConnected(roomCode, participantId, false);
      if (updated) broadcastAdventure(updated, 'room:state');
    } else if (kind === 'quiz') {
      const updated = quizStore.setConnected(roomCode, participantId, false);
      if (updated) broadcastQuiz(updated, 'quiz:state');
    } else if (kind === 'race') {
      const updated = raceStore.setConnected(roomCode, participantId, false);
      if (updated) broadcastRace(updated, 'race:state');
    }
  };

  const attachSocket = (ws: WebSocket, kind: ChannelKind, roomCode: string, participantId: string) => {
    detachSocket(ws);
    socketSessions.set(ws, { kind, roomCode, participantId });
    const key = channelKey(kind, roomCode);
    let bucket = channelSockets.get(key);
    if (!bucket) {
      bucket = new Set<WebSocket>();
      channelSockets.set(key, bucket);
    }
    bucket.add(ws);
  };

  // Authoritative server tick for AI bots in active Racing Tournament rooms (250ms cadence)
  let lastBotTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dtSec = Math.min(0.3, (now - lastBotTick) / 1000);
    lastBotTick = now;

    for (const code of raceStore.getActiveRoomCodes()) {
      const updated = raceStore.stepBots(code, dtSec, now);
      if (updated) {
        broadcastRace(updated, 'race:state');
      }
    }
  }, 250);

  // Unified REST room lookup across all 3 Eduverse games
  app.get('/api/rooms/:code', (req, res) => {
    const code = sanitizeRoomCode(req.params.code);

    const adv = adventureStore.getPublicRoom(code);
    if (adv) {
      res.json({
        ok: true,
        gameType: 'adventure',
        room: {
          code: adv.code,
          hostName: adv.hostName,
          grade: adv.grade,
          targetLevels: adv.targetLevels,
          status: adv.status,
          participantCount: adv.participants.length,
        },
      });
      return;
    }

    const qz = quizStore.getPublicRoom(code);
    if (qz) {
      res.json({
        ok: true,
        gameType: 'quiz',
        room: {
          code: qz.code,
          hostName: qz.hostName,
          grade: qz.grade,
          questionCount: qz.questionCount,
          status: qz.status,
          participantCount: qz.participants.length,
        },
      });
      return;
    }

    const rc = raceStore.getPublicRoom(code);
    if (rc) {
      res.json({
        ok: true,
        gameType: 'race',
        room: {
          code: rc.code,
          hostName: rc.hostName,
          grade: rc.grade,
          totalLaps: rc.totalLaps,
          status: rc.phase,
          participantCount: rc.participants.filter((p) => !p.isBot).length,
        },
      });
      return;
    }

    res.status(404).json({ ok: false, error: 'Room tidak ditemukan.' });
  });

  // Mount Vite middleware in development or static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Unified Real-Time WebSocket server for all 3 Classroom Games on /ws/arena
  const wss = new WebSocketServer({
    server,
    path: '/ws/arena',
    maxPayload: 16 * 1024,
  });

  wss.on('connection', (ws) => {
    socketSessions.set(ws, { kind: null, roomCode: null, participantId: null });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'room:error', error: 'Format pesan tidak valid.' });
        return;
      }

      const type = msg.type;

      // ================= GAME 1: ADVENTURE CLASSROOM RACE =================
      if (type === 'room:create') {
        const created = adventureStore.createRoom({
          hostName: msg.name,
          heroId: msg.heroId,
          grade: msg.grade,
          targetLevels: msg.targetLevels,
        });
        attachSocket(ws, 'adventure', created.room.code, created.participantId);
        sendJson(ws, {
          type: 'room:created',
          room: created.room,
          participantId: created.participantId,
          hostToken: created.hostToken,
        });
        return;
      }

      if (type === 'room:join') {
        const joined = adventureStore.joinRoom({
          code: msg.code,
          name: msg.name,
          heroId: msg.heroId,
        });
        if (!joined.ok) {
          sendJson(ws, { type: 'room:error', error: joined.error });
          return;
        }
        attachSocket(ws, 'adventure', joined.room.code, joined.participantId);
        sendJson(ws, {
          type: 'room:joined',
          room: joined.room,
          participantId: joined.participantId,
        });
        broadcastAdventure(joined.room, 'room:state');
        return;
      }

      if (type === 'room:start') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || session.kind !== 'adventure') return;
        const started = adventureStore.startRace({
          code: session.roomCode,
          hostToken: msg.hostToken,
        });
        if (!started.ok) {
          sendJson(ws, { type: 'room:error', error: started.error });
          return;
        }
        broadcastAdventure(started.room, 'room:started');
        return;
      }

      if (type === 'room:progress') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || !session.participantId || session.kind !== 'adventure') return;
        const updated = adventureStore.updateProgress({
          code: session.roomCode,
          participantId: session.participantId,
          levelIndex: msg.levelIndex,
          keysCollected: msg.keysCollected,
          score: msg.score,
          hearts: msg.hearts,
          finished: Boolean(msg.finished),
        });
        if (updated) broadcastAdventure(updated, 'room:state');
        return;
      }

      if (type === 'room:leave') {
        detachSocket(ws);
        sendJson(ws, { type: 'room:left' });
        return;
      }

      // ================= GAME 2: KUIS PINTAR SEKELAS =================
      if (type === 'quiz:create') {
        const created = quizStore.createRoom(
          {
            hostName: msg.name,
            heroId: msg.heroId,
            grade: msg.grade,
            questionCount: msg.questionCount,
          },
          getAllReservedCodes()
        );
        attachSocket(ws, 'quiz', created.room.code, created.participantId);
        sendJson(ws, {
          type: 'quiz:created',
          room: created.room,
          participantId: created.participantId,
          hostToken: created.hostToken,
        });
        return;
      }

      if (type === 'quiz:join') {
        const joined = quizStore.joinRoom({
          code: msg.code,
          name: msg.name,
          heroId: msg.heroId,
        });
        if (!joined.ok) {
          sendJson(ws, { type: 'quiz:error', error: joined.error });
          return;
        }
        attachSocket(ws, 'quiz', joined.room.code, joined.participantId);
        sendJson(ws, {
          type: 'quiz:joined',
          room: joined.room,
          participantId: joined.participantId,
        });
        broadcastQuiz(joined.room, 'quiz:state');
        return;
      }

      if (type === 'quiz:start') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || session.kind !== 'quiz') return;
        const started = quizStore.startQuiz({
          code: session.roomCode,
          hostToken: msg.hostToken,
        });
        if (!started.ok) {
          sendJson(ws, { type: 'quiz:error', error: started.error });
          return;
        }
        broadcastQuiz(started.room, 'quiz:state');
        return;
      }

      if (type === 'quiz:answer') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || !session.participantId || session.kind !== 'quiz') return;
        const res = quizStore.submitAnswer({
          code: session.roomCode,
          participantId: session.participantId,
          answerIndex: msg.answerIndex,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'quiz:error', error: res.error });
          return;
        }
        broadcastQuiz(res.room, 'quiz:state');
        return;
      }

      if (type === 'quiz:reveal') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || session.kind !== 'quiz') return;
        const res = quizStore.revealQuestion({
          code: session.roomCode,
          hostToken: msg.hostToken,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'quiz:error', error: res.error });
          return;
        }
        broadcastQuiz(res.room, 'quiz:state');
        return;
      }

      if (type === 'quiz:next') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || session.kind !== 'quiz') return;
        const res = quizStore.nextQuestion({
          code: session.roomCode,
          hostToken: msg.hostToken,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'quiz:error', error: res.error });
          return;
        }
        broadcastQuiz(res.room, 'quiz:state');
        return;
      }

      if (type === 'quiz:leave') {
        detachSocket(ws);
        sendJson(ws, { type: 'quiz:left' });
        return;
      }

      // ================= GAME 3: BALAPAN EDUKASI TURNAMEN 20P =================
      if (type === 'race:create') {
        const created = raceStore.createRoom(
          {
            hostName: msg.name,
            heroId: msg.heroId,
            grade: msg.grade,
            totalLaps: msg.totalLaps,
            fillWithBots: msg.fillWithBots,
          },
          getAllReservedCodes()
        );
        attachSocket(ws, 'race', created.room.code, created.participantId);
        sendJson(ws, {
          type: 'race:created',
          room: created.room,
          participantId: created.participantId,
          hostToken: created.hostToken,
        });
        return;
      }

      if (type === 'race:join') {
        const joined = raceStore.joinRoom({
          code: msg.code,
          name: msg.name,
          heroId: msg.heroId,
        });
        if (!joined.ok) {
          sendJson(ws, { type: 'race:error', error: joined.error });
          return;
        }
        attachSocket(ws, 'race', joined.room.code, joined.participantId);
        sendJson(ws, {
          type: 'race:joined',
          room: joined.room,
          participantId: joined.participantId,
        });
        broadcastRace(joined.room, 'race:state');
        return;
      }

      if (type === 'race:start') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || session.kind !== 'race') return;
        const started = raceStore.startTournament({
          code: session.roomCode,
          hostToken: msg.hostToken,
        });
        if (!started.ok) {
          sendJson(ws, { type: 'race:error', error: started.error });
          return;
        }
        broadcastRace(started.room, 'race:state');
        return;
      }

      if (type === 'race:start_final') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || session.kind !== 'race') return;
        const started = raceStore.startFinal({
          code: session.roomCode,
          hostToken: msg.hostToken,
        });
        if (!started.ok) {
          sendJson(ws, { type: 'race:error', error: started.error });
          return;
        }
        broadcastRace(started.room, 'race:state');
        return;
      }

      if (type === 'race:progress') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || !session.participantId || session.kind !== 'race') return;
        const updated = raceStore.updateHumanRacer({
          code: session.roomCode,
          participantId: session.participantId,
          lap: msg.lap,
          s: msg.s,
          laneOffset: msg.laneOffset,
          totalProgress: msg.totalProgress,
          speed: msg.speed,
          turboActive: Boolean(msg.turboActive),
          shieldActive: msg.shieldActive !== undefined ? Boolean(msg.shieldActive) : undefined,
          finished: Boolean(msg.finished),
        });
        if (updated) broadcastRace(updated, 'race:state');
        return;
      }

      if (type === 'race:use_item') {
        const session = socketSessions.get(ws);
        if (!session?.roomCode || !session.participantId || session.kind !== 'race') return;
        const res = raceStore.useRaceItem({
          code: session.roomCode,
          participantId: session.participantId,
          item: msg.item,
          requestedTargetId: msg.requestedTargetId,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'race:error', error: res.error });
          return;
        }
        broadcastRace(res.room, 'race:event', res.event);
        return;
      }

      if (type === 'race:leave') {
        detachSocket(ws);
        sendJson(ws, { type: 'race:left' });
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`EDUVERSE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EDUVERSE server:', err);
  process.exit(1);
});
