import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface GenerateKaizenDraftInput {
  problemDescription?: string;
  improvementIdea?: string;
}

type ServerlessRequest = IncomingMessage & {
  body?: unknown;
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
    const body = (await readJsonBody(req)) as GenerateKaizenDraftInput;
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

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userPrompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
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
      },
    });

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      sendJson(res, 502, { error: 'Model tidak mengembalikan hasil draf Kaizen.' });
      return;
    }

    const parsed = JSON.parse(rawJson) as {
      title?: string;
      beforeDescription?: string;
      afterDescription?: string;
      benchmarkQuantitativeText?: string;
      benchmarkQualitativeText?: string;
      benefitQuantitativeText?: string;
      benefitQualitativeText?: string;
      classification?: {
        quality?: boolean;
        cost?: boolean;
        delivery?: boolean;
        safety?: boolean;
      };
    };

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
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat isi Kaizen otomatis.';
    const status =
      message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : 500;
    sendJson(res, status, { error: message });
  }
}
