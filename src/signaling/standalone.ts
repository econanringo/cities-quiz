import { createServer } from 'node:http';
import { attachSignaling } from './attach';

const port = Number(process.env['SIGNAL_PORT'] || 4001);

const server = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('municipality-quiz signaling');
});

attachSignaling(server);

server.listen(port, () => {
  console.log(`Signaling server listening on ws://localhost:${port}/signal`);
});
