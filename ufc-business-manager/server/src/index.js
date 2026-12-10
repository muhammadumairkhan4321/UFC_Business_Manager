import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 4800);
const app = createApp();

app.listen(PORT, '127.0.0.1', () => {
  console.log(`UMAIR FOREIGN CROCKERY (UFC) Business Suite running offline at http://127.0.0.1:${PORT}`);
});
