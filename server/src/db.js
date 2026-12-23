import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { rootDir } from './env.js';

export async function connectMongo(explicitUrl) {
  const uri = explicitUrl || process.env.MONGO_URL;
  if (uri) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    return {
      uri,
      embedded: false,
      async stop() {
        await mongoose.disconnect();
      },
    };
  }

  const local = 'mongodb://127.0.0.1:27017/krikbuzz';
  try {
    await mongoose.connect(local, { serverSelectionTimeoutMS: 400 });
    return {
      uri: local,
      embedded: false,
      async stop() {
        await mongoose.disconnect();
      },
    };
  } catch {
    await mongoose.disconnect().catch(() => {});
  }

  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const dbPath = path.join(rootDir, 'data', 'mongo');
  fs.mkdirSync(dbPath, { recursive: true });
  const mongod = await MongoMemoryServer.create({
    instance: {
      dbPath,
      dbName: 'krikbuzz',
      storageEngine: 'wiredTiger',
    },
  });
  const embeddedUri = mongod.getUri('krikbuzz');
  await mongoose.connect(embeddedUri);
  return {
    uri: embeddedUri,
    embedded: true,
    async stop() {
      await mongoose.disconnect();
      await mongod.stop({ doCleanup: false, force: false });
    },
  };
}
