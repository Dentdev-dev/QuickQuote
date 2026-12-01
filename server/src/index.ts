import 'dotenv/config';
import { app } from './app.js';
import { startLifecycleTasks } from './services/lifecycle.js';

const port = Number(process.env.PORT ?? 3000);

app.listen(port, '0.0.0.0', () => {
  console.info('QuickQuote API listening at http://127.0.0.1:' + port);
  startLifecycleTasks();
});
