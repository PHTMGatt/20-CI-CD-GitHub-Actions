import app from './app.js';
import db from './config/connection.js';

const PORT = process.env.PORT || 3001;

db.once('open', () => {
  app.listen(PORT, () => console.log(`🌍 Now listening on localhost:${PORT}`));
});
