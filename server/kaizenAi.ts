import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export type EnhanceFieldType =
  | 'title'
  | 'beforeDescription'
  | 'afterDescription'
  | 'benchmarkQuantitative'
  | 'benchmarkQualitative'
  | 'benefitQuantitative'
  | 'benefitQualitative';

export interface EnhanceParagraphInput {
  text?: string;
  field?: EnhanceFieldType;
  contextTitle?: string;
  mode?: 'polish' | 'concise' | 'detailed';
}

export interface GenerateKaizenDraftInput {
  problemDescription?: string;
  improvementIdea?: string;
}

export interface GeneratedKaizenDraft {
  title: string;
  beforeDescription: string;
  afterDescription: string;
  benchmarkQuantitativeText: string;
  benchmarkQualitativeText: string;
  benefitQuantitativeText: string;
  benefitQualitativeText: string;
  classification: {
    quality: boolean;
    cost: boolean;
    delivery: boolean;
    safety: boolean;
  };
}

export class ApiValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientOverload(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithResilience(
  ai: GoogleGenAI,
  contents: string,
  baseConfig: Record<string, unknown>,
  primaryThinkingLevel: ThinkingLevel
) {
  const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 600 },
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 250 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const config = attempt.useThinking
        ? { ...baseConfig, thinkingConfig: { thinkingLevel: primaryThinkingLevel } }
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

export function resolveCorsOrigin(requestOrigin?: string): string | null {
  const configured = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (configured.length > 0) {
    if (requestOrigin && configured.includes(requestOrigin)) {
      return requestOrigin;
    }
    return null;
  }

  return '*';
}

export function resolveHttpStatus(err: unknown): { status: number; message: string } {
  if (err instanceof ApiValidationError) {
    return { status: err.status, message: err.message };
  }
  const rawMessage =
    err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses permintaan AI.';

  if (isTransientOverload(err)) {
    return {
      status: 503,
      message:
        'Server AI Gemini sedang sangat sibuk (503). Tunggu beberapa detik lalu coba klik lagi.',
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'API key Gemini tidak valid atau tidak memiliki izin. Periksa GEMINI_API_KEY di server.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message: 'Kuota permintaan API Gemini sedang mencapai batas sementara. Coba lagi sebentar lagi.',
    };
  }
  return { status: 500, message: rawMessage };
}

export async function enhanceParagraph(input: EnhanceParagraphInput): Promise<string> {
  const rawText = typeof input.text === 'string' ? input.text.trim() : '';
  if (!rawText) {
    throw new ApiValidationError(
      'Tulis minimal beberapa kata terlebih dahulu sebelum menekan Enhance Paragraf.',
      400
    );
  }

  const safeField: EnhanceFieldType =
    input.field && input.field in FIELD_GUIDANCE ? input.field : 'beforeDescription';

  const styleInstruction =
    input.mode === 'concise'
      ? 'Buat lebih singkat, padat, dan langsung ke inti agar hemat ruang di kertas A4.'
      : input.mode === 'detailed'
      ? 'Perjelas alur sebab-akibat dan istilah operasional manufaktur agar lebih meyakinkan juri Kaizen, namun tetap rapi untuk 1 halaman A4.'
      : 'Tingkatkan tata bahasa, kejelasan, dan struktur kalimat agar profesional, rapi, dan siap dinilai manajemen/juri Kaizen.';

  const ai = getGeminiClient();
  const contents = [
    input.contextTitle ? `Judul Kaizen: ${input.contextTitle}` : '',
    `Bagian formulir: ${safeField}`,
    `Teks asli pengguna:\n"""\n${rawText}\n"""`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await generateWithResilience(
    ai,
    contents,
    {
      systemInstruction: [
        'Anda adalah editor profesional Kaizen / Suggestion System di industri manufaktur Indonesia.',
        FIELD_GUIDANCE[safeField],
        styleInstruction,
        'Aturan wajib: Balas HANYA dengan teks hasil perbaikan dalam bahasa Indonesia yang natural dan profesional. Jangan tambahkan pembukaan, penutup, markdown bold (**), atau penjelasan tambahan.',
      ].join(' '),
    },
    ThinkingLevel.LOW
  );

  const enhanced = (response.text ?? '').trim();
  if (!enhanced) {
    throw new ApiValidationError('Model tidak mengembalikan teks hasil perbaikan.', 502);
  }

  return enhanced;
}

export async function generateKaizenDraft(
  input: GenerateKaizenDraftInput
): Promise<GeneratedKaizenDraft> {
  const rawProblem =
    typeof input.problemDescription === 'string' ? input.problemDescription.trim() : '';
  const rawImprovement =
    typeof input.improvementIdea === 'string' ? input.improvementIdea.trim() : '';

  if (!rawProblem && !rawImprovement) {
    throw new ApiValidationError(
      'Tuliskan penjelasan masalah dan/atau perbaikannya terlebih dahulu sebelum membuat isi otomatis.',
      400
    );
  }

  const ai = getGeminiClient();
  const userPrompt = [
    rawProblem ? `PENJELASAN MASALAH / KONDISI AWAL:\n"""\n${rawProblem}\n"""` : '',
    rawImprovement ? `PENJELASAN PERBAIKAN / IDE KAIZEN:\n"""\n${rawImprovement}\n"""` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await generateWithResilience(
    ai,
    userPrompt,
    {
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
    ThinkingLevel.LOW
  );

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new ApiValidationError('Model tidak mengembalikan hasil draf Kaizen.', 502);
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

  return {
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
  };
}
