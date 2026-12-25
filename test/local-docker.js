// Guards for the local Docker server (docs/specs/2026-12-24-local-docker.md): the port stays on loopback, the token
// is mounted read-only, and the image's Node major is one CI tests.
import assert from "node:assert/strict";
import fs from "node:fs";

// Same parsing as test/ci-node-versions.js (importing it would run its tests and exit).
const dockerNodeMajor = (df) => { const m = /^\s*FROM\s+(?:--platform=\S+\s+)?node:(\d+)/im.exec(df); return m ? Number(m[1]) : null; };
const ciNodeMajors = (wf) => [...wf.matchAll(/^\s*node-version:\s*["']?(\d+)(?:\.[\d.x]*)?["']?\s*(?:#.*)?$/gm)].map((m) => Number(m[1]));

/** Port mappings from the compose file's `ports:` lists, as written (quotes removed). */
export function composePorts(yaml) {
  const out = [];
  let inPorts = false, indent = -1;
  for (const line of yaml.split(/\r?\n/)) {
    if (/^\s*#/.test(line) || !line.trim()) continue;
    const lead = line.match(/^\s*/)[0].length;
    if (/^\s*ports:\s*$/.test(line)) { inPorts = true; indent = lead; continue; }
    if (inPorts) {
      const m = /^\s*-\s*["']?([^"'#\s]+)["']?/.exec(line);
      if (m && lead > indent) { out.push(m[1]); continue; }
      inPorts = false;
    }
  }
  return out;
}
/** Problems with port mappings; empty means every mapping binds a loopback address. */
export function portProblems(ports) {
  if (!ports.length) return ["no ports found"];
  return ports.filter((p) => !/^(127\.0\.0\.1|\[::1\]):\d+:\d+(\/tcp)?$/.test(p)).map((p) => `port ${p} is not bound to loopback`);
}

const compose = fs.readFileSync("deploy/local/compose.yaml", "utf8");
const dockerfile = fs.readFileSync("deploy/local/Dockerfile", "utf8");
const ci = fs.readFileSync(".github/workflows/ci.yml", "utf8");

const tests = [
  ["the real compose file publishes on loopback only", () => assert.deepEqual(portProblems(composePorts(compose)), [])],
  ["the real compose file mounts the token read-only", () => assert.match(compose, /\/\.bb-token:\/app\/\.bb-token:ro\s*$/m)],
  ["the real compose file requires BB_DATA_DIR", () => assert.doesNotMatch(compose, /\$\{BB_DATA_DIR(?!:\?)/)],
  ["the local image's Node major is tested by CI", () => assert.ok(ciNodeMajors(ci).includes(dockerNodeMajor(dockerfile)))],
  ["the local image keeps the watchdog and auto check-ins off", () => assert.match(dockerfile, /BB_CHECKIN_AUTO=0 BB_WATCHDOG_MIN=0/)],
  ["parses quoted and bare mappings", () => assert.deepEqual(composePorts('s:\n  a:\n    ports:\n      - "127.0.0.1:1:1"\n      - 2:2\n    volumes:\n      - x:y\n'), ["127.0.0.1:1:1", "2:2"])],
  ["accepts IPv4 and IPv6 loopback", () => assert.deepEqual(portProblems(["127.0.0.1:12525:12525", "[::1]:12525:12525"]), [])],
  ["rejects a mapping with no host address", () => assert.match(portProblems(["12525:12525"]).join(), /12525:12525 is not bound/)],
  ["rejects 0.0.0.0", () => assert.match(portProblems(["0.0.0.0:12525:12525"]).join(), /not bound to loopback/)],
  ["rejects a LAN address", () => assert.match(portProblems(["192.168.1.5:12525:12525"]).join(), /not bound to loopback/)],
  ["fails when there are no ports", () => assert.deepEqual(portProblems([]), ["no ports found"])],
];

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, "\n", e.message); }
}
process.exit(failed ? 1 : 0);
