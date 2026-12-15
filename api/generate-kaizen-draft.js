import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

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
    const rawProblem =
      typeof body.problemDescription === 'string' ? body.problemDescription.trim() : '';
    const rawImprovement =
      typeof body.improvementIdea === 'string' ? body.improvementIdea.trim() : '';

    if (!rawProblem && !rawImprovement) {
      sendJson(res, 400, {
        error:
          'Tuliskan penjelasan masalah dan/atau perbaikannya terlebih dahulu sebelum membuat isi otomatis.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      sendJson(res, 500, { error: 'GEMINI_API_KEY belum dikonfigurasi di server.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const userPrompt = [
      rawProblem ? `PENJELASAN MASALAH / KONDISI AWAL:\n"""\n${rawProblem}\n"""` : '',
      rawImprovement ? `PENJELASAN PERBAIKAN / IDE KAIZEN:\n"""\n${rawImprovement}\n"""` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await generateWithResilience(ai, userPrompt, {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description:
              'Judul Ide Kaizen yang singkat, profesional, maksimal 2 baris (boleh gunakan \\n untuk baris kedua berupa nama alat/solusi dalam tanda kurung).',
          },
          beforeDescription: {
            type: Type.STRING,
            description:
              'Deskripsi kondisi BEFORE dalam 3-5 poin ringkas berawalan "- " dipisahkan baris baru (\\n). Pertahankan semua angka dan fakta dari pengguna.',
          },
          afterDescription: {
            type: Type.STRING,
            description:
              'Deskripsi perbaikan AFTER dalam 3-5 poin ringkas berawalan "- " dipisahkan baris baru (\\n). Jika ada spesifikasi material atau catatan teknis penting, tambahkan di akhir dengan baris "Note: ...".',
          },
          benchmarkQuantitativeText: {
            type: Type.STRING,
            description:
              'Data kuantitatif kondisi awal (BENCHMARK DATA - QUANTITATIVE) menggunakan format poin "- " dan rincian hitungan "= " per baris. Hitung secara matematis akurat dari angka pengguna; jika angka tidak disebutkan pengguna, tuliskan indikator terukur yang relevan dengan placeholder [isi data] tanpa mengarang angka palsu.',
          },
          benchmarkQualitativeText: {
            type: Type.STRING,
            description:
              'Dampak kualitatif masalah awal (BENCHMARK DATA - QUALITATIVE) dalam 2-4 poin ringkas berawalan "- " (mis. kelelahan/fatigue, hambatan proses, risiko defect/safety).',
          },
          benefitQuantitativeText: {
            type: Type.STRING,
            description:
              'Manfaat terukur sesudah perbaikan (BENEFIT - QUANTITATIVE) menggunakan format "- " dan "= " yang langsung membandingkan hasil penghematan terhadap Benchmark Data.',
          },
          benefitQualitativeText: {
            type: Type.STRING,
            description:
              'Manfaat kualitatif sesudah perbaikan (BENEFIT - QUALITATIVE) dalam 2-4 poin ringkas berawalan "- " (mis. ergonomi lebih baik, alur kerja lancar, keselamatan meningkat).',
          },
          classification: {
            type: Type.OBJECT,
            properties: {
              quality: { type: Type.BOOLEAN },
              cost: { type: Type.BOOLEAN },
              delivery: { type: Type.BOOLEAN },
              safety: { type: Type.BOOLEAN },
            },
            required: ['quality', 'cost', 'delivery', 'safety'],
          },
        },
        required: [
          'title',
          'beforeDescription',
          'afterDescription',
          'benchmarkQuantitativeText',
          'benchmarkQualitativeText',
          'benefitQuantitativeText',
          'benefitQualitativeText',
          'classification',
        ],
      },
      systemInstruction: [
        'Anda adalah konsultan Kaizen / Suggestion System senior di industri manufaktur Indonesia.',
        'Tugas Anda adalah mengubah penjelasan masalah dan ide perbaikan dari pengguna menjadi isian lengkap lembar Kaizen One Sheet (Sugestion System Form) yang rapi, akurat, padat, dan siap dicetak 1 halaman A4 Landscape.',
        'Gunakan bahasa Indonesia manufaktur yang natural dan profesional (istilah umum seperti Manpower, Cycle Time, Downtime, Defect, Ergonomi, Movement diperbolehkan).',
        'JANGAN gunakan markdown bold (**), italic (*), atau penomoran selain tanda hubung "- " dan tanda sama dengan "= " untuk hitungan.',
        'Pastikan perhitungan di Benchmark Quantitative dan Benefit Quantitative konsisten satu sama lain dan berdasarkan fakta pengguna.',
      ].join(' '),
    });

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      sendJson(res, 502, { error: 'Model tidak mengembalikan hasil draf Kaizen.' });
      return;
    }

    const parsed = JSON.parse(rawJson);

    sendJson(res, 200, {
      draft: {
        title: (parsed.title ?? '').trim(),
        beforeDescription: (parsed.beforeDescription ?? '').trim(),
        afterDescription: (parsed.afterDescription ?? '').trim(),
        benchmarkQuantitativeText: (parsed.benchmarkQuantitativeText ?? '').trim(),
        benchmarkQualitativeText: (parsed.benchmarkQualitativeText ?? '').trim(),
        benefitQuantitativeText: (parsed.benefitQuantitativeText ?? '').trim(),
        benefitQualitativeText: (parsed.benefitQualitativeText ?? '').trim(),
        classification: {
          quality: Boolean(parsed.classification?.quality),
          cost: Boolean(parsed.classification?.cost),
          delivery: Boolean(parsed.classification?.delivery),
          safety: Boolean(parsed.classification?.safety),
        },
      },
    });
  } catch (err) {
    const rawMessage =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat isi Kaizen otomatis.';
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
