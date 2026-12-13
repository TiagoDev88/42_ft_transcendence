// TCP relay for `make studio` (#159). Development only.
//
// Prisma Studio 7 has no --hostname option and listens on 127.0.0.1 inside
// its container. Docker delivers a published port to the container's network
// interface, never to its loopback, so a plain `-p 127.0.0.1:5555:5555` gets
// "connection reset". This relay listens on the container's interface (5556)
// and forwards to Studio on loopback (5555). On the host, the published port
// stays bound to 127.0.0.1 (see the Makefile).
//
// Node's built-in `net` only: no dependency, nothing to install.
import net from "node:net";

const LISTEN_PORT = 5556;
const STUDIO_PORT = 5555;

net
  .createServer((client) => {
    const studio = net.connect(STUDIO_PORT, "127.0.0.1");
    // One side failing (browser tab closed, Studio not ready yet) closes both,
    // instead of crashing the relay with an unhandled 'error' event.
    const close = () => {
      client.destroy();
      studio.destroy();
    };
    client.on("error", close);
    studio.on("error", close);
    client.pipe(studio).pipe(client);
  })
  .listen(LISTEN_PORT, "0.0.0.0");
