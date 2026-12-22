import { createServer } from 'node:http';
import handler from './lib/handler.mjs';

const PORT = Number(process.env.PORT || 3000);
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

createServer(handler).listen(PORT, () => {
  console.log(`Iron Atlas on ${BASE_URL} (OAuth ${process.env.HEVY_CLIENT_ID ? 'configured' : 'NOT configured'})`);
});
