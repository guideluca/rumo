// Roda no GitHub Actions a cada 15 min: busca a fila de notificações no
// Apps Script e entrega no celular via Web Push.
import webpush from 'web-push';

const { RUMO_API_URL, RUMO_TOKEN, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
if (!RUMO_API_URL || !RUMO_TOKEN || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.log('Segredos ainda não configurados (RUMO_API_URL, RUMO_TOKEN, VAPID_*). Nada a fazer.');
  process.exit(0);
}

async function api(action, payload = {}) {
  const res = await fetch(RUMO_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: RUMO_TOKEN, action, payload }),
    redirect: 'follow',
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error);
  return json.data;
}

webpush.setVapidDetails('mailto:avisos@rumo.app', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const { subscriptions, notifications } = await api('pushQueue');
console.log(`${notifications.length} notificação(ões) para ${subscriptions.length} aparelho(s)`);
const expired = new Set();
for (const n of notifications) {
  for (const sub of subscriptions) {
    if (expired.has(sub.endpoint)) continue;
    try {
      await webpush.sendNotification(sub, JSON.stringify(n), { TTL: 6 * 3600 });
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) expired.add(sub.endpoint);
      else console.error('Falha ao enviar:', e.statusCode, e.body || e.message);
    }
  }
}
if (expired.size) await api('pushResult', { expired: [...expired] });
console.log('Pronto.');
