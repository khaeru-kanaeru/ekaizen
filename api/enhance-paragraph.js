import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const FIELD_GUIDANCE = {
  title:
    'Rapikan menjadi judul Kaizen / Suggestion System yang ringkas, jelas, profesional, dan langsung menggambarkan tujuan perbaikan (boleh 1-2 baris, bahasa Indonesia industri manufaktur). Jangan beri tanda kutip.',
  beforeDescription:
    'Perbaiki menjadi poin-poin deskripsi kondisi BEFORE yang runtut, jelas, profesional, dan padat untuk lembar Kaizen / Suggestion System manufaktur. Gunakan awalan tanda hubung "- " per poin. Pertahankan semua angka, ukuran, satuan, dan fakta asli pengguna tanpa mengarang data baru.',
  afterDescription:
    'Perbaiki menjadi poin-poin deskripsi perbaikan AFTER yang jelas, terstruktur, dan profesional untuk lembar Kaizen / Suggestion System. Gunakan awalan tanda hubung "- " per poin. Jika ada baris "Request Material" atau "Note:", pertahankan di bagian bawah dengan format persis "Note: ...". Jangan mengarang angka baru.',
  benchmarkQuantitative:
    'Rapikan data kuantitatif awal (BENCHMARK DATA - QUANTITATIVE) agar mudah dibaca dengan struktur poin "- " dan langkah perhitungan "= " yang konsisten. Pertahankan seluruh angka dan hasil perhitungan pengguna secara akurat.',
  benchmarkQualitative:
    'Perbaiki uraian kondisi kualitatif awal (BENCHMARK DATA - QUALITATIVE) menjadi poin-poin profesional yang ringkas dan jelas (misalnya terkait ergonomi, fatigue, hambatan proses, atau risiko kualitas). Gunakan awalan "- " per poin.',
  benefitQuantitative:
    'Rapikan data manfaat kuantitatif (BENEFIT - QUANTITATIVE) agar dampak penghematan waktu, biaya, atau penurunan defect terlihat tegas dan terstruktur dengan awalan "- " dan "= ". Pertahankan semua angka asli pengguna.',
  benefitQualitative:
    'Perbaiki uraian manfaat kualitatif (BENEFIT - QUALITATIVE) menjadi poin-poin profesional yang ringkas, meyakinkan, dan sesuai standar Kaizen / Lean Manufacturing. Gunakan awalan "- " per poin.',
};

function resolveCorsOrigin(requestOrigin) {
  const configured = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (configured.length > 0) {
    return requestOrigin && configured.includes(requestOrigin) ? requestOrigin : null;
  }
  return '*';
}

function isTransientOverload(err) {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  );
}

async function generateWithResilience(ai, contents, baseConfig) {
  const attempts = [
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 600 },
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 250 },
  ];

  let lastError;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const config = attempt.useThinking
        ? { ...baseConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : { ...baseConfig };
      return await ai.models.generateContent({
        model: attempt.model,
        contents,
        config,
      });
    } catch (err) {
      lastError = err;
      if (!isTransientOverload(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  const originHeader =
    typeof req.headers?.origin === 'string' ? req.headers.origin : undefined;
  const corsOrigin = resolveCorsOrigin(originHeader);
  if (corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    if (corsOrigin !== '*') {
      res.setHeader('Vary', 'Origin');
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      sendJson(res, 400, {
        error: 'Tulis minimal beberapa kata terlebih dahulu sebelum menekan Enhance Paragraf.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      sendJson(res, 500, { error: 'GEMINI_API_KEY belum dikonfigurasi di server.' });
      return;
    }

    const safeField =
      typeof body.field === 'string' && body.field in FIELD_GUIDANCE
        ? body.field
        : 'beforeDescription';

    const styleInstruction =
      body.mode === 'concise'
        ? 'Buat lebih singkat, padat, dan langsung ke inti agar hemat ruang di kertas A4.'
        : body.mode === 'detailed'
        ? 'Perjelas alur sebab-akibat dan istilah operasional manufaktur agar lebih meyakinkan juri Kaizen, namun tetap rapi untuk 1 halaman A4.'
        : 'Tingkatkan tata bahasa, kejelasan, dan struktur kalimat agar profesional, rapi, dan siap dinilai manajemen/juri Kaizen.';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contents = [
      body.contextTitle ? `Judul Kaizen: ${body.contextTitle}` : '',
      `Bagian formulir: ${safeField}`,
      `Teks asli pengguna:\n"""\n${rawText}\n"""`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await generateWithResilience(ai, contents, {
      systemInstruction: [
        'Anda adalah editor profesional Kaizen / Suggestion System di industri manufaktur Indonesia.',
        FIELD_GUIDANCE[safeField],
        styleInstruction,
        'Aturan wajib: Balas HANYA dengan teks hasil perbaikan dalam bahasa Indonesia yang natural dan profesional. Jangan tambahkan pembukaan, penutup, markdown bold (**), atau penjelasan tambahan.',
      ].join(' '),
    });

    const enhanced = (response.text ?? '').trim();
    if (!enhanced) {
      sendJson(res, 502, { error: 'Model tidak mengembalikan teks hasil perbaikan.' });
      return;
    }

    sendJson(res, 200, { enhanced });
  } catch (err) {
    const rawMessage =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses Enhance Paragraf.';
    if (isTransientOverload(err)) {
      sendJson(res, 503, {
        error:
          'Server AI Gemini sedang sangat sibuk (503). Tunggu beberapa detik lalu coba klik lagi.',
      });
      return;
    }
    const status =
      rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')
        ? 403
        : rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')
        ? 429
        : 500;
    const message =
      status === 403
        ? 'API key Gemini tidak valid atau tidak memiliki izin. Periksa GEMINI_API_KEY di server.'
        : status === 429
        ? 'Kuota permintaan API Gemini sedang mencapai batas sementara. Coba lagi sebentar lagi.'
        : rawMessage;
    sendJson(res, status, { error: message });
  }
}
