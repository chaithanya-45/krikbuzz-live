import mongoose from 'mongoose';
import webpush from 'web-push';

const Setting = mongoose.model('Setting', new mongoose.Schema({ _id: String, value: Object }));
const Sub = mongoose.model('PushSub', new mongoose.Schema({
  endpoint: { type: String, unique: true }, userId: String, data: Object,
}));

// Only real browser push services are accepted, so the server cannot be pointed elsewhere.
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
let keys;
let lastSent = 0;

// Keys are generated once and kept in the database, so no extra setup is needed.
export async function initPush() {
  await Setting.updateOne({ _id: 'vapid' }, { $setOnInsert: { value: webpush.generateVAPIDKeys() } }, { upsert: true });
  keys = (await Setting.findById('vapid').lean()).value;
  webpush.setVapidDetails(`mailto:${process.env.ADMIN_EMAIL || 'admin@krikbuzz.live'}`, keys.publicKey, keys.privateKey);
}

export const publicKey = () => keys.publicKey;

export async function saveSubscription(userId, data) {
  let url;
  try {
    url = new URL(data?.endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || !HOSTS.test(url.hostname) || !data.keys?.p256dh || !data.keys?.auth) return false;
  await Sub.updateOne({ endpoint: data.endpoint }, { userId, data }, { upsert: true });
  return true;
}

export const removeSubscription = (userId, endpoint) => Sub.deleteOne({ userId, endpoint: String(endpoint) });

// The demo takes wickets often, so send at most one alert a minute.
export async function notifyWicket(body) {
  if (Date.now() - lastSent < 60_000) return;
  lastSent = Date.now();
  const payload = JSON.stringify({ title: 'Wicket!', body });
  for (const sub of await Sub.find().lean()) {
    webpush.sendNotification(sub.data, payload, { TTL: 60, timeout: 5000 }).catch(async (err) => {
      if (err.statusCode === 404 || err.statusCode === 410) await Sub.deleteOne({ _id: sub._id });
    });
  }
}
