const http = require("http");
const net = require("net");

const CHUNK = 16384;
const HIGH_WATER = 512 * 1024;
const LOW_WATER = 192 * 1024;

let server = null;
let port = 0;
let starting = null;
let limitKBps = 0;
let nextAt = 0;
let timer = null;
let tunnels = 0;
let idleStopTimer = null;
const queue = [];

function currentRate() {
  return Math.max(1024, (Number(limitKBps) || 0) * 1024);
}

function pump() {
  if (timer) return;
  const step = () => {
    timer = null;
    while (queue.length) {
      const now = Date.now();
      if (limitKBps > 0 && now < nextAt) {
        timer = setTimeout(step, Math.max(1, Math.min(200, nextAt - now)));
        return;
      }
      const item = queue.shift();
      const tunnel = item.tunnel;
      if (tunnel) {
        tunnel.pending = Math.max(0, tunnel.pending - item.data.length);
        if (tunnel.paused && tunnel.pending <= LOW_WATER && tunnel.src && !tunnel.src.destroyed) {
          tunnel.paused = false;
          try { tunnel.src.resume(); } catch { }
        }
      }
      if (item.dest.destroyed || !item.dest.writable) continue;
      try { item.dest.write(item.data); } catch { }
      if (tunnel && tunnel.endAfterDrain && tunnel.pending <= 0) {
        tunnel.endAfterDrain = false;
        try { item.dest.end(); } catch { }
      }
      if (limitKBps <= 0) continue;
      const delay = (item.data.length / currentRate()) * 1000;
      nextAt = Math.max(now, nextAt) + delay;
      if (nextAt > now) {
        timer = setTimeout(step, Math.max(1, Math.min(200, nextAt - now)));
        return;
      }
    }
  };
  step();
}

function enqueue(tunnel, data) {
  if (!data || !data.length) return;
  tunnel.pending += data.length;
  for (let i = 0; i < data.length; i += CHUNK) {
    queue.push({ dest: tunnel.dest, data: data.subarray(i, i + CHUNK), tunnel });
  }
  if (!tunnel.paused && tunnel.pending > HIGH_WATER && tunnel.src && !tunnel.src.destroyed) {
    tunnel.paused = true;
    try { tunnel.src.pause(); } catch { }
  }
  pump();
}

function parseTarget(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/^\[?([^\]]+?)\]?:(\d+)$/);
  if (m) return { host: m[1], port: Number(m[2]) || 443 };
  return { host: s.replace(/:\d+$/, ""), port: 443 };
}

function handleConnect(req, clientSocket, head) {
  const { host, port: targetPort } = parseTarget(req.url);
  if (!host) {
    try { clientSocket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); } catch { }
    return;
  }
  let connected = false;
  let counted = true;
  tunnels += 1;
  if (idleStopTimer) {
    clearTimeout(idleStopTimer);
    idleStopTimer = null;
  }
  const dec = () => {
    if (!counted) return;
    counted = false;
    tunnels = Math.max(0, tunnels - 1);
    if (tunnels === 0 && limitKBps <= 0 && !idleStopTimer) {
      idleStopTimer = setTimeout(() => {
        idleStopTimer = null;
        if (tunnels === 0 && limitKBps <= 0) stop();
      }, 1200);
    }
  };
  const up = net.connect(targetPort, host, () => {
    connected = true;
    try { clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n"); } catch { }
    if (head && head.length) {
      try { up.write(head); } catch { }
    }
  });
  try { up.setNoDelay(true); clientSocket.setNoDelay(true); } catch { }
  const tunnel = { dest: clientSocket, src: up, pending: 0, paused: false, endAfterDrain: false };
  up.on("data", (chunk) => enqueue(tunnel, chunk));
  clientSocket.on("data", (chunk) => {
    try { if (!up.destroyed) up.write(chunk); } catch { }
  });
  const kill = () => {
    try { up.destroy(); } catch { }
    try { clientSocket.destroy(); } catch { }
    dec();
  };
  up.on("error", () => {
    if (!connected) {
      try { clientSocket.end("HTTP/1.1 502 Bad Gateway\r\n\r\n"); } catch { }
    }
    kill();
  });
  clientSocket.on("error", kill);
  up.on("close", () => {
    try {
      if (tunnel.pending > 0) tunnel.endAfterDrain = true;
      else clientSocket.end();
    } catch { }
    dec();
  });
  clientSocket.on("close", () => { try { up.end(); } catch { } dec(); });
  clientSocket.on("timeout", kill);
  up.on("timeout", kill);
}

function handleRequest(req, res) {
  let target;
  try {
    target = new URL(req.url);
  } catch {
    try { res.writeHead(400); res.end(); } catch { }
    return;
  }
  if (target.protocol !== "http:") {
    try { res.writeHead(400); res.end(); } catch { }
    return;
  }
  let up;
  try {
    up = http.request({
      hostname: target.hostname,
      port: Number(target.port) || 80,
      path: target.pathname + target.search,
      method: req.method,
      headers: { ...req.headers, host: target.host }
    }, (upRes) => {
      try {
        res.writeHead(upRes.statusCode || 502, upRes.headers);
        upRes.pipe(res);
      } catch { }
    });
  } catch {
    try { res.writeHead(502); res.end(); } catch { }
    return;
  }
  up.on("error", () => {
    try { res.writeHead(502); res.end(); } catch { }
  });
  req.pipe(up);
}

function createServer() {
  const srv = http.createServer((req, res) => {
    try { handleRequest(req, res); } catch { try { res.writeHead(502); res.end(); } catch { } }
  });
  srv.on("connect", (req, socket, head) => {
    try { handleConnect(req, socket, head); } catch { try { socket.destroy(); } catch { } }
  });
  srv.on("clientError", (_err, socket) => { try { socket.destroy(); } catch { } });
  return srv;
}

function stop() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (idleStopTimer) {
    clearTimeout(idleStopTimer);
    idleStopTimer = null;
  }
  queue.length = 0;
  nextAt = 0;
  if (server) {
    try { server.close(); } catch { }
    server = null;
    port = 0;
  }
  starting = null;
}

async function configure(limit) {
  limitKBps = Math.max(0, Number(limit) || 0);
  if (limitKBps <= 0) {
    if (tunnels > 0 && server && port) return `http://127.0.0.1:${port}`;
    stop();
    return "";
  }
  if (idleStopTimer) {
    clearTimeout(idleStopTimer);
    idleStopTimer = null;
  }
  if (server && port) return `http://127.0.0.1:${port}`;
  if (starting) return starting;
  starting = new Promise((resolve) => {
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      resolve(val);
    };
    try {
      const srv = createServer();
      srv.on("error", () => {
        finish("");
        if (server === srv) {
          server = null;
          port = 0;
        }
      });
      srv.listen(0, "127.0.0.1", () => {
        if (limitKBps <= 0) {
          try { srv.close(); } catch { }
          finish("");
          return;
        }
        server = srv;
        port = srv.address().port;
        finish(`http://127.0.0.1:${port}`);
      });
      setTimeout(() => finish(port ? `http://127.0.0.1:${port}` : ""), 4000);
    } catch {
      finish("");
    }
  });
  const url = await starting;
  starting = null;
  return url;
}

function envFor(proxyUrl) {
  const url = String(proxyUrl || "");
  if (!url) return null;
  return {
    HTTPS_PROXY: url,
    https_proxy: url,
    HTTP_PROXY: url,
    http_proxy: url,
    NO_PROXY: "",
    no_proxy: ""
  };
}

function active() {
  return { running: !!server, port, limitKBps, queued: queue.length, rate: currentRate() };
}

module.exports = { configure, envFor, stop, active };
