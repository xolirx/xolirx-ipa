const fs = require("fs");
const path = require("path");
const { app } = require("electron");

let logDir = null;
let logFile = null;

function init() {
  if (logFile) return;
  logDir = path.join(app.getPath("userData"), "logs");
  fs.mkdirSync(logDir, { recursive: true });
  logFile = path.join(logDir, "app.log");
}

function log(category, message) {
  try {
    init();
    const line = `${new Date().toISOString()} [${String(category || "APP").toUpperCase()}] ${String(message || "").replace(/\r?\n/g, " ")}\n`;
    fs.appendFileSync(logFile, line, "utf8");
  } catch {

  }
}

function read(limit = 300) {
  try {
    init();
    if (!fs.existsSync(logFile)) return "";
    const lines = fs.readFileSync(logFile, "utf8").split(/\r?\n/);
    return lines.slice(-Math.max(1, limit)).join("\n");
  } catch {
    return "";
  }
}

function pathOf() {
  init();
  return logFile;
}

module.exports = { log, read, pathOf };
