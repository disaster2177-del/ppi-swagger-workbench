/**
 * Data access for the UI. Talks to the Express API / Socket.IO server, or to
 * the in-browser demo engine when built with VITE_DEMO=true.
 */
const DEMO = import.meta.env.VITE_DEMO === 'true';

let demoEngine = null; // a promise, so simultaneous callers share one engine
function demo() {
  demoEngine ??= import('../demo/demoEngine.js').then(({ createDemoEngine }) => createDemoEngine());
  return demoEngine;
}

// One Socket.IO connection, shared by the PPI and the Health tab.
let shared = null; // { socket: Promise<Socket>, users }

/** Calls onReady(socket) once available; returns a release function that closes the socket after its last user. */
function withSharedSocket(onReady) {
  if (!shared) {
    shared = {
      users: 0,
      socket: import('socket.io-client').then(({ io }) => io(import.meta.env.VITE_SOCKET_URL || undefined, { transports: ['websocket', 'polling'] })),
    };
  }
  const mine = shared;
  mine.users += 1;
  let released = false;
  let detach;
  mine.socket.then((socket) => {
    if (!released) detach = onReady(socket);
  });
  return () => {
    released = true;
    detach?.();
    mine.users -= 1;
    if (mine.users === 0) {
      if (shared === mine) shared = null;
      mine.socket.then((socket) => socket.disconnect());
    }
  };
}

/** Adds listeners, reports the connection state, and asks for the current data on every (re)connect. */
function listen(socket, listeners, onConnection, requestEvent) {
  const all = {
    ...listeners,
    connect: () => {
      onConnection('connected');
      socket.emit(requestEvent);
    },
    disconnect: () => onConnection('disconnected'),
    connect_error: () => onConnection('error'),
  };
  for (const [event, fn] of Object.entries(all)) socket.on(event, fn);
  if (socket.connected) all.connect();
  return () => {
    for (const [event, fn] of Object.entries(all)) socket.off(event, fn);
  };
}

/**
 * Subscribe to equipment health. Handlers: onSnapshot({ equipment, errors }),
 * onBatch({ upserts, deletes, errors }), onConnection(state). Returns an unsubscribe function.
 */
export function subscribeHealth({ onSnapshot, onBatch, onConnection }) {
  if (DEMO) {
    let offs = [];
    let cancelled = false;
    demo().then((engine) => {
      if (cancelled) return;
      offs = [engine.on('health', onSnapshot), engine.on('healthBatch', onBatch)];
      onConnection('connected');
    });
    return () => {
      cancelled = true;
      offs.forEach((off) => off());
    };
  }
  return withSharedSocket((socket) => listen(socket, { 'health:snapshot': onSnapshot, 'health:batch': onBatch }, onConnection, 'health:request'));
}

/**
 * Subscribe to the live picture. Handlers: onSnapshot(list), onBatch({upserts, deletes}),
 * onStatus(status), onConnection('connecting'|'connected'|'disconnected'|'error').
 * Returns an unsubscribe function.
 */
export function subscribe({ onSnapshot, onBatch, onStatus, onConnection }) {
  let cleanup = () => {};
  let cancelled = false;

  if (DEMO) {
    demo().then((engine) => {
      if (cancelled) return;
      const offs = [engine.on('snapshot', onSnapshot), engine.on('batch', onBatch), engine.on('status', onStatus)];
      engine.start();
      onConnection('connected');
      cleanup = () => {
        offs.forEach((off) => off());
        engine.stop();
      };
    });
  } else {
    cleanup = withSharedSocket((socket) =>
      listen(socket, { snapshot: onSnapshot, 'geometry:batch': onBatch, status: onStatus }, onConnection, 'snapshot:request'),
    );
  }

  return () => {
    cancelled = true;
    cleanup();
  };
}

export async function getErrors() {
  if (DEMO) return (await demo()).errors();
  const res = await fetch('/api/errors');
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

export async function getHistory(id, limit = 50) {
  if (DEMO) return (await demo()).history(id).slice(0, limit);
  const res = await fetch(`/api/geometries/${encodeURIComponent(id)}/history?limit=${limit}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body;
}

/** Drop an object from the live picture. Resolves true if it is gone. */
export async function deleteObject(id) {
  if (DEMO) {
    (await demo()).remove(id);
    return true;
  }
  const res = await fetch(`/api/geometries/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return res.ok || res.status === 404;
}
