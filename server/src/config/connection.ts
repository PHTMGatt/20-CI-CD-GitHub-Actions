import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import mongoose from 'mongoose';

// Without a database there is no quiz, so say why and stop instead of crashing with a stack trace.
mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/techquiz').catch((err) => {
  console.error(`Could not reach MongoDB: ${err.message}`);
  process.exit(1);
});

export default mongoose.connection;
