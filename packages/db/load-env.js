const path = require("path");
const { spawn } = require("child_process");

require("dotenv").config({
  path: path.join(__dirname, "..", "..", ".env"),
  override: true,
});

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("usage: node load-env.js <command> [args...]");
  process.exit(1);
}

const child = spawn(cmd, args, { stdio: "inherit", env: process.env, shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
