import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

type EnhanceFieldType =
  | 'title'
  | 'beforeDescription'
  | 'afterDescription'
  | 'benchmarkQuantitative'
  | 'benchmarkQualitative'
  | 'benefitQuantitative'
  | 'benefitQualitative';

interface EnhanceParagraphInput {
  text?: string;
  field?: EnhanceFieldType;
  contextTitle?: string;
  mode?: 'polish' | 'concise' | 'detailed';
}

type ServerlessRequest = IncomingMessage & {
  body?: unknown;
};

const FIELD_GUIDANCE: Record<EnhanceFieldType, string> = {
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

function resolveCorsOrigin(requestOrigin?: string): string | null {
  const configured = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (configured.length > 0) {
    return requestOrigin && configured.includes(requestOrigin) ? requestOrigin : null;
  }
  return '*';
}

async function readJsonBody(req: ServerlessRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default async function handler(
  req: ServerlessRequest,
  res: ServerResponse
): Promise<void> {
  const originHeader =
    typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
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
    const body = (await readJsonBody(req)) as EnhanceParagraphInput;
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

    const safeField: EnhanceFieldType =
      body.field && body.field in FIELD_GUIDANCE ? body.field : 'beforeDescription';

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

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        body.contextTitle ? `Judul Kaizen: ${body.contextTitle}` : '',
        `Bagian formulir: ${safeField}`,
        `Teks asli pengguna:\n"""\n${rawText}\n"""`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'Anda adalah editor profesional Kaizen / Suggestion System di industri manufaktur Indonesia.',
          FIELD_GUIDANCE[safeField],
          styleInstruction,
          'Aturan wajib: Balas HANYA dengan teks hasil perbaikan dalam bahasa Indonesia yang natural dan profesional. Jangan tambahkan pembukaan, penutup, markdown bold (**), atau penjelasan tambahan.',
        ].join(' '),
      },
    });

    const enhanced = (response.text ?? '').trim();
    if (!enhanced) {
      sendJson(res, 502, { error: 'Model tidak mengembalikan teks hasil perbaikan.' });
      return;
    }

    sendJson(res, 200, { enhanced });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses Enhance Paragraf.';
    const status =
      message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : 500;
    sendJson(res, status, { error: message });
  }
}
