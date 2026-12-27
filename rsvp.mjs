const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function json(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: JSON_HEADERS,
  });
}

export default async function rsvp(request) {
  if (request.method !== 'POST') {
    return json(405, { message: 'Бұл сұрау әдісіне рұқсат жоқ.' });
  }

  // Prevent cross-origin sites from silently submitting names to this endpoint.
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return json(403, { message: 'Сұрауға рұқсат жоқ.' });
      }
    } catch {
      return json(403, { message: 'Сұрауға рұқсат жоқ.' });
    }
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 5000) {
    return json(413, { message: 'Жіберілген мәлімет тым үлкен.' });
  }

  let rawBody;
  try {
    rawBody = await request.text();
    if (rawBody.length > 5000) {
      return json(413, { message: 'Жіберілген мәлімет тым үлкен.' });
    }
  } catch {
    return json(400, { message: 'Мәліметті оқу мүмкін болмады.' });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody || '{}');
  } catch {
    return json(400, { message: 'Мәлімет пішімі дұрыс емес.' });
  }

  // Honeypot field: bots often fill hidden fields; silently ignore those requests.
  if (typeof payload.website === 'string' && payload.website.trim()) {
    return json(200, { ok: true });
  }

  const fullName = typeof payload.fullName === 'string'
    ? payload.fullName
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100)
    : '';

  if (fullName.length < 3) {
    return json(400, { message: 'Аты-жөніңізді толық жазыңыз.' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    return json(503, {
      message: 'Қатысуды растау әлі бапталмаған. Кейінірек қайталап көріңіз.',
    });
  }

  const message = [
    '🎉 Қатысу туралы жаңа растау!',
    '',
    `👤 Қонақтың аты-жөні: ${fullName}`,
    '🎊 Қалжа тойы мен Қоныс тойы',
    '📅 17.01.2027',
    '🕑 14:00',
    '📍 Көкшетау, Вишневая көшесі, 541 (Маяк)',
  ].join('\n');

  let telegramResponse;
  try {
    telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: message }),
        signal: AbortSignal.timeout(10000),
      },
    );
  } catch {
    return json(502, {
      message: 'Telegram-ға қосылу мүмкін болмады. Кейінірек қайталап көріңіз.',
    });
  }

  const telegramResult = await telegramResponse.json().catch(() => ({}));
  if (!telegramResponse.ok || !telegramResult.ok) {
    // Keep credentials and provider details out of the browser response and logs.
    console.error('Telegram notification failed with HTTP status:', telegramResponse.status);
    return json(502, {
      message: 'Хабарлама Telegram-ға жіберілмеді. Кейінірек қайталап көріңіз.',
    });
  }

  return json(200, { ok: true });
}

export const config = {
  path: '/api/rsvp',
};
