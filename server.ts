import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type EnhanceFieldType =
  | 'title'
  | 'beforeDescription'
  | 'afterDescription'
  | 'benchmarkQuantitative'
  | 'benchmarkQualitative'
  | 'benefitQuantitative'
  | 'benefitQualitative';

const FIELD_GUIDANCE: Record<EnhanceFieldType, string> = {
  title:
    'Rapikan menjadi judul Kaizen / Suggestion System yang ringkas, jelas, profesional, dan langsung menggambarkan tujuan perbaikan (boleh 1-2 baris, bahasa Indonesia industri manufaktur). Jangan beri tanda kutip.',
  beforeDescription:
    'Perbaiki menjadi poin-poin deskripsi kondisi BEFORE yang runtut, jelas, profesional, dan padat untuk lembar Kaizen / Suggestion System manufaktur. Gunakan awalan tanda hubung "- " per poin. Pertahankan semua angka, ukuran, satuan, dan fakta asli pengguna tanpa mengarang data baru.',
  afterDescription:
    'Perbaiki menjadi poin-poin deskripsi perbaikan AFTER yang jelas, terstruktur, dan profesional untuk lembar Kaizen / Suggestion System. Gunakan awalan "- " per poin. Jika ada baris "Request Material" atau "Note:", pertahankan di bagian bawah dengan format persis "Note: ...". Jangan mengarang angka baru.',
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/enhance-paragraph', async (req, res) => {
    try {
      const { text, field, contextTitle, mode } = req.body as {
        text?: string;
        field?: EnhanceFieldType;
        contextTitle?: string;
        mode?: 'polish' | 'concise' | 'detailed';
      };

      const rawText = typeof text === 'string' ? text.trim() : '';
      if (!rawText) {
        res.status(400).json({
          error: 'Tulis minimal beberapa kata terlebih dahulu sebelum menekan Enhance Paragraf.',
        });
        return;
      }

      const safeField: EnhanceFieldType =
        field && field in FIELD_GUIDANCE ? field : 'beforeDescription';

      const styleInstruction =
        mode === 'concise'
          ? 'Buat lebih singkat, padat, dan langsung ke inti agar hemat ruang di kertas A4.'
          : mode === 'detailed'
          ? 'Perjelas alur sebab-akibat dan istilah operasional manufaktur agar lebih meyakinkan juri Kaizen, namun tetap rapi untuk 1 halaman A4.'
          : 'Tingkatkan tata bahasa, kejelasan, dan struktur kalimat agar profesional, rapi, dan siap dinilai manajemen/juri Kaizen.';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          contextTitle ? `Judul Kaizen: ${contextTitle}` : '',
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
        res.status(502).json({ error: 'Model tidak mengembalikan teks hasil perbaikan.' });
        return;
      }

      res.json({ enhanced });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses Enhance Paragraf.';
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/generate-kaizen-draft', async (req, res) => {
    try {
      const { problemDescription, improvementIdea } = req.body as {
        problemDescription?: string;
        improvementIdea?: string;
      };

      const rawProblem =
        typeof problemDescription === 'string' ? problemDescription.trim() : '';
      const rawImprovement =
        typeof improvementIdea === 'string' ? improvementIdea.trim() : '';

      if (!rawProblem && !rawImprovement) {
        res.status(400).json({
          error:
            'Tuliskan penjelasan masalah dan/atau perbaikannya terlebih dahulu sebelum membuat isi otomatis.',
        });
        return;
      }

      const ai = getGeminiClient();
      const userPrompt = [
        rawProblem
          ? `PENJELASAN MASALAH / KONDISI AWAL:\n"""\n${rawProblem}\n"""`
          : '',
        rawImprovement
          ? `PENJELASAN PERBAIKAN / IDE KAIZEN:\n"""\n${rawImprovement}\n"""`
          : '',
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
        res.status(502).json({
          error: 'Model tidak mengembalikan hasil draf Kaizen.',
        });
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

      res.json({
        draft: {
          title: (parsed.title ?? '').trim(),
          beforeDescription: (parsed.beforeDescription ?? '').trim(),
          afterDescription: (parsed.afterDescription ?? '').trim(),
          benchmarkQuantitativeText: (
            parsed.benchmarkQuantitativeText ?? ''
          ).trim(),
          benchmarkQualitativeText: (
            parsed.benchmarkQualitativeText ?? ''
          ).trim(),
          benefitQuantitativeText: (
            parsed.benefitQuantitativeText ?? ''
          ).trim(),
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
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat membuat isi Kaizen otomatis.';
      const status =
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KaizenSheet server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
