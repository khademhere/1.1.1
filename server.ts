import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseScannedReceiptJson,
  validateScanReceiptPayload,
} from './src/utils/receiptScan.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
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

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/scan-receipt', async (req, res) => {
    const validation = validateScanReceiptPayload(req.body);
    if (!validation.ok) {
      res.status(validation.status).json({ error: validation.error });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch {
      res.status(503).json({
        error:
          'Receipt scanning requires a configured GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: validation.mimeType,
                data: validation.imageBase64,
              },
            },
            {
              text:
                'Extract the merchant name, final total paid amount, 3-letter ISO currency code, receipt date (YYYY-MM-DD), best matching category (lodging, meals, transit, or other), itemized lineItems (each with label and amount, excluding subtotal/tax/tip/grand total), taxAmount, and tipAmount from this receipt image. Return empty string, empty array, or 0 if a field is unreadable.',
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a precise itemized receipt parser for a group travel expense splitter. Extract only values visibly printed on the receipt image. Prefer the final grand total (including tax/tip) over subtotals. Put individual dishes, drinks, tickets, or products in lineItems—never put subtotal, tax, tip, service fee summaries, discounts, or grand total lines inside lineItems. Format dates strictly as YYYY-MM-DD.',
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              merchant: {
                type: Type.STRING,
                description:
                  'Concise merchant or venue name for the expense description, e.g. "Ichiran Ramen" or "JR East Shinkansen".',
              },
              totalAmount: {
                type: Type.NUMBER,
                description:
                  'Final total amount paid as a positive decimal number without currency symbols, or 0 if unreadable.',
              },
              currency: {
                type: Type.STRING,
                description:
                  '3-letter ISO 4217 currency code such as USD, JPY, EUR, GBP, CAD, or AUD, or empty string if unclear.',
              },
              date: {
                type: Type.STRING,
                description:
                  'Receipt transaction date formatted as YYYY-MM-DD, or empty string if not visible.',
              },
              category: {
                type: Type.STRING,
                description:
                  'Best matching trip expense category: lodging, meals, transit, or other.',
              },
              taxAmount: {
                type: Type.NUMBER,
                description:
                  'Tax, VAT, GST, or sales tax amount printed on the receipt as a non-negative number, or 0 if not listed.',
              },
              tipAmount: {
                type: Type.NUMBER,
                description:
                  'Tip, gratuity, or service charge amount printed on the receipt as a non-negative number, or 0 if not listed.',
              },
              lineItems: {
                type: Type.ARRAY,
                description:
                  'List of individual purchased line items shown on the receipt. Exclude subtotal, tax, tip, and grand total lines.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: {
                      type: Type.STRING,
                      description: 'Short readable item name (include quantity if > 1, e.g. "2x Tonkotsu Ramen").',
                    },
                    amount: {
                      type: Type.NUMBER,
                      description: 'Line total price for this item as a positive number without currency symbols.',
                    },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = response.text ?? '';
      const extracted = parseScannedReceiptJson(rawText);
      if (!extracted) {
        res.status(422).json({
          error:
            'Could not read the receipt total, merchant, or date from this photo. Try a clearer photo or enter details manually.',
        });
        return;
      }

      res.json({ receipt: extracted });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to analyze receipt image.';
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      const safeStatus = status >= 400 && status < 600 ? status : 502;

      if (safeStatus === 401 || safeStatus === 403) {
        res.status(safeStatus).json({
          error:
            'Unable to verify the Gemini API key. Check your key in Settings > Secrets.',
        });
        return;
      }

      if (safeStatus === 429) {
        res.status(429).json({
          error: 'Receipt scanner rate limit reached. Please try again in a moment.',
        });
        return;
      }

      res.status(safeStatus).json({
        error: `Receipt scanning failed: ${message}`,
      });
    }
  });

  if (IS_PRODUCTION) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Wayfare Split server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
