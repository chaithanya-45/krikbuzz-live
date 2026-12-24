import { useState } from 'react';
import { api } from './api.js';

const supported = 'serviceWorker' in navigator && 'PushManager' in window;

const toBytes = (base64) => Uint8Array.from(
  atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0),
);

export default function Alerts() {
  const [status, setStatus] = useState('');
  if (!supported) return null;

  async function enable() {
    try {
      setStatus('Turning on…');
      if ((await Notification.requestPermission()) !== 'granted') return setStatus('Notifications are blocked');
      await navigator.serviceWorker.register('/sw.js');
      const registration = await navigator.serviceWorker.ready;
      const { key } = await api('/push/key');
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: toBytes(key),
      });
      await api('/push/subscribe', subscription.toJSON());
      setStatus('Wicket alerts are on');
    } catch (err) {
      setStatus(err.message);
    }
  }

  return (
    <p className="row">
      <button onClick={enable}>🔔 Wicket alerts</button>
      <span role="status">{status}</span>
    </p>
  );
}
