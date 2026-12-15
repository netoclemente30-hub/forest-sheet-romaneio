// Test processes may never connect to remote hosts. Explicit local integration
// tests may use loopback outside CI; they cannot use an external Supabase.
const net = require("node:net");
const dgram = require("node:dgram");
const dns = require("node:dns");
const blocked = () => {
  throw new Error("Rede externa bloqueada na suíte de testes. Use mocks locais.");
};
dgram.Socket.prototype.send = blocked;
for (const name of Object.keys(dns)) {
  if (name === "lookupService" || name.startsWith("resolve") || name === "reverse") {
    if (typeof dns[name] === "function") dns[name] = blocked;
  }
}
for (const name of Object.keys(dns.promises)) {
  if (
    (name === "lookupService" || name.startsWith("resolve") || name === "reverse") &&
    typeof dns.promises[name] === "function"
  )
    dns.promises[name] = async () => blocked();
}
dns.lookup = (hostname, options, callback) => {
  if (hostname !== "localhost") return blocked();
  const cb = typeof options === "function" ? options : callback;
  const all = typeof options === "object" && options?.all;
  queueMicrotask(() =>
    all ? cb(null, [{ address: "127.0.0.1", family: 4 }]) : cb(null, "127.0.0.1", 4),
  );
};
dns.promises.lookup = async (hostname, options) => {
  if (hostname !== "localhost") return blocked();
  const address = { address: "127.0.0.1", family: 4 };
  return options?.all ? [address] : address;
};
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const target =
    typeof args[0] === "object" && args[0] !== null
      ? args[0]
      : typeof args[0] === "string"
        ? { path: args[0] }
        : { port: args[0], host: args[1] };
  const local = process.env.TEST_INTEGRATION_LOCAL === "1" && !process.env.CI;
  const host = typeof target.host === "string" ? target.host : "localhost";
  if (target.path || (local && ["localhost", "127.0.0.1", "::1"].includes(host))) {
    return originalConnect.apply(this, args);
  }
  return blocked();
};
