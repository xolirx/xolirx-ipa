const { spawn } = require("child_process");

function run(file, args, options = {}) {
  const { cwd, timeout = 180000, env } = options;
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let child;
    try {
      child = spawn(file, args, {
        cwd,
        windowsHide: true,
        env: { ...process.env, ...(env || {}) }
      });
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
      try { child.kill(); } catch {  }
      finish({ code: -1, stdout, stderr, timeout: true });
    }, timeout);
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stderr.on("data", (d) => { stderr += d.toString(); });
    child.on("error", (e) => finish({ code: -1, stdout, stderr: stderr + String(e), error: true }));
    child.on("close", (code) => finish({ code, stdout, stderr }));
  });
}

function killTree(pid) {
  if (!pid) return;
  try {
    const killer = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
    killer.on("error", () => {});
  } catch {

  }
}

function clean(s) {
  return String(s || "")
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/\r/g, "")
    .trim();
}

module.exports = { run, killTree, clean };
