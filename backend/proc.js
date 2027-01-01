const { spawn, spawnSync } = require("child_process");

const children = new Set();

function track(child) {
  if (!child) return child;
  children.add(child);
  const drop = () => children.delete(child);
  child.once("close", drop);
  child.once("exit", drop);
  child.once("error", drop);
  return child;
}

function run(file, args, options = {}) {
  const { cwd, timeout = 180000, env } = options;
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let child;
    try {
      child = track(spawn(file, args, {
        cwd,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, ...(env || {}) }
      }));
    } catch (e) {
      resolve({ code: -1, stdout: "", stderr: String(e && e.message ? e.message : e) });
      return;
    }
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      try { if (child.pid) killTree(child.pid, true); } catch { }
      try { child.kill(); } catch { }
      finish({ code: -1, stdout, stderr, timeout: true });
    }, timeout);
    if (child.stdout) child.stdout.on("data", (d) => { stdout += d.toString(); });
    if (child.stderr) child.stderr.on("data", (d) => { stderr += d.toString(); });
    child.on("error", (e) => finish({ code: -1, stdout, stderr: stderr + String(e), error: true }));
    child.on("close", (code) => finish({ code, stdout, stderr }));
  });
}

function killTree(pid, sync = false) {
  if (!pid) return;
  try {
    if (sync) {
      spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true, timeout: 2500 });
      return;
    }
    const killer = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
    killer.on("error", () => {});
  } catch {

  }
}

function killAll() {
  let count = 0;
  for (const child of Array.from(children)) {
    children.delete(child);
    try {
      if (child.pid) {
        killTree(child.pid, true);
        count += 1;
      }
    } catch {

    }
    try { child.kill(); } catch { }
  }
  return count;
}

function clean(s) {
  return String(s || "")
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/\r/g, "")
    .trim();
}

module.exports = { run, track, killTree, killAll, clean };
