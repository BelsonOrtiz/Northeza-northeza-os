import { createApp } from './app.ts';
const token = process.env.NORTHEZA_DEMO_TOKEN ?? '';
const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const host = process.env.HOST ?? '127.0.0.1';
const server = createApp({ token });
server.listen(port, host, () => console.log('Northeza sandbox listening on', host, port));
