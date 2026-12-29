import { spawn } from "node:child_process";

/** Run a command. Its output is shown as it comes when `show` is set, otherwise only if it fails. Resolves to its standard output. */
export function run(command, args, { env = process.env, show = false, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, cwd, stdio: show ? "inherit" : ["ignore", "pipe", "pipe"] });
    let out = "";
    let all = "";
    child.stdout?.on("data", (data) => ((out += data), (all += data)));
    child.stderr?.on("data", (data) => (all += data));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve(out) : reject(new Error(`${command} ${args.join(" ")} failed\n${all}`))));
  });
}
