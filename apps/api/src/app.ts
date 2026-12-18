// OWNER: Hardik (apps/api). Mounts routes only. Logic lives in routes/ and services/.
import { Hono } from 'hono';
import { health } from './routes/health';
import { parseL3 } from './routes/parse-l3';
import { advice } from './routes/advice';
import { khata } from './routes/khata';
import { bill } from './routes/bill';

export const app = new Hono();
app.route('/api/health', health);
app.route('/api/parse-l3', parseL3);
app.route('/api/advice', advice);
app.route('/api/bill', bill);
app.route('/k', khata);
