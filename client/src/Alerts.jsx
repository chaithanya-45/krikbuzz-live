import { useEffect, useState } from 'react';
import { api } from './api.js';

const supported = 'serviceWorker' in navigator && 'PushManager' in window;
const toBytes = (base64) => Uint8Array.from(
  atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0),
);
const current = async () => (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription();

export async function turnOffAlerts() {
  if (!supported) return;
  const subscription = await current();
  if (!subscription) return;
  await api('/push/unsubscribe', { endpoint: subscription.endpoint }).catch(() => {});
  await subscription.unsubscribe();
}

export default function Alerts() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (supported) current().then((s) => setOn(Boolean(s))).catch(() => {});
  }, []);

  if (!supported) return <p>This browser does not support notifications.</p>;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      if (on) {
        await turnOffAlerts();
        setOn(false);
      } else {
        if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked in your browser settings');
        await navigator.serviceWorker.register('/sw.js');
        const registration = await navigator.serviceWorker.ready;
        const { key } = await api('/push/key');
        const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
        await api('/push/subscribe', subscription.toJSON());
        setOn(true);
      }
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <>
      <p className="row between">
        <span>Wicket alerts</span>
        <button role="switch" aria-checked={on} aria-label="Wicket alerts" disabled={busy} onClick={toggle}>{on ? 'On' : 'Off'}</button>
      </p>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
