import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseQuickExpenseJson,
  validateParseExpensePayload,
} from './src/utils/quickExpense.ts';
import {
  parseScannedReceiptJson,
  validateScanReceiptPayload,
} from './src/utils/receiptScan.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = 'gemini-helium';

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

function sendGeminiErrorResponse(
  res: Response,
  err: unknown,
  featureLabel: string,
) {
  const message =
    err instanceof Error ? err.message : `Failed to process ${featureLabel}.`;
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
      error: `${featureLabel} rate limit reached. Please try again in a moment.`,
    });
    return;
  }

  res.status(safeStatus).json({
    error: `${featureLabel} failed: ${message}`,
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
      const geoPromptHint = validation.geoHint
        ? ` Capture location coordinates (${validation.geoHint.source === 'exif' ? 'photo EXIF GPS' : 'device GPS'}): ${validation.geoHint.lat.toFixed(4)}, ${validation.geoHint.lng.toFixed(4)}. Use these coordinates only to disambiguate ambiguous symbols like ¥ or $ when no explicit ISO code or printed address overrides them.`
        : '';

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction:
          'You are a precise itemized receipt parser for a group travel expense splitter. Extract only values visibly printed on the receipt image. Prefer the final grand total (including tax/tip) over subtotals. Put individual dishes, drinks, tickets, or products in lineItems—never put subtotal, tax, tip, service fee summaries, discounts, or grand total lines inside lineItems. Format dates strictly as YYYY-MM-DD. Pay special attention to printed currency symbols (e.g. ¥, €, £, CHF, ₩, ฿, S$, CA$, A$, ₹, HK$, NT$, kr, $) and any printed merchant city, country, postal code, phone prefix, or VAT/tax label to determine the exact ISO 4217 currency abroad.',
        generation_config: {
          thinking_level: 'low',
        },
        input: [
          {
            type: 'image',
            mime_type: validation.mimeType,
            data: validation.imageBase64,
          },
          {
            type: 'text',
            text:
              `Extract the merchant name, final total paid amount, printed currencySymbol (exact symbol or prefix such as ¥, €, £, $, CA$, S$, ฿, ₩, CHF, ₹, kr), 3-letter ISO 4217 currency code (any global currency, e.g. USD, EUR, GBP, JPY, CAD, AUD, CHF, KRW, THB, SGD, MXN, CNY, INR, HKD, TWD), detectedLocation (city, country, 2-letter countryCode, short printed address if visible), receipt date (YYYY-MM-DD), best matching category (lodging, meals, transit, or other), itemized lineItems (each with label and amount, excluding subtotal/tax/tip/grand total), taxAmount, and tipAmount from this receipt image.${geoPromptHint} Return empty string, empty array, or 0 if a field is unreadable.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              merchant: {
                type: 'string',
                description:
                  'Concise merchant or venue name for the expense description, e.g. "Ichiran Ramen" or "JR East Shinkansen".',
              },
              totalAmount: {
                type: 'number',
                description:
                  'Final total amount paid as a positive decimal number without currency symbols, or 0 if unreadable.',
              },
              currencySymbol: {
                type: 'string',
                description:
                  'Exact printed currency symbol or short prefix on the receipt (e.g. "¥", "￥", "€", "£", "CHF", "฿", "₩", "S$", "CA$", "A$", "₹", "kr", "$"), or empty string if none is visible.',
              },
              currency: {
                type: 'string',
                description:
                  '3-letter ISO 4217 currency code (any world currency such as USD, JPY, EUR, GBP, CAD, AUD, CHF, KRW, THB, SGD, MXN, CNY, INR, HKD, TWD, SEK, NOK, DKK), inferred from printed symbol/code/location, or empty string if unclear.',
              },
              detectedLocation: {
                type: 'object',
                description:
                  'Merchant location visibly printed on the receipt (address, city, country, postal code/tax ID hints). Return empty strings if not printed.',
                properties: {
                  city: {
                    type: 'string',
                    description: 'City or district printed on the receipt, e.g. "Kyoto", "Paris", "Bangkok".',
                  },
                  country: {
                    type: 'string',
                    description: 'Country name inferred from printed address/language/VAT, e.g. "Japan", "France", "Thailand".',
                  },
                  countryCode: {
                    type: 'string',
                    description: '2-letter ISO 3166-1 alpha-2 country code, e.g. "JP", "FR", "TH", "CH", "KR", "US".',
                  },
                  address: {
                    type: 'string',
                    description: 'Short printed street address or neighborhood line, or empty string if omitted.',
                  },
                },
              },
              date: {
                type: 'string',
                description:
                  'Receipt transaction date formatted as YYYY-MM-DD, or empty string if not visible.',
              },
              category: {
                type: 'string',
                description:
                  'Best matching trip expense category: lodging, meals, transit, or other.',
              },
              taxAmount: {
                type: 'number',
                description:
                  'Tax, VAT, GST, or sales tax amount printed on the receipt as a non-negative number, or 0 if not listed.',
              },
              tipAmount: {
                type: 'number',
                description:
                  'Tip, gratuity, or service charge amount printed on the receipt as a non-negative number, or 0 if not listed.',
              },
              lineItems: {
                type: 'array',
                description:
                  'List of individual purchased line items shown on the receipt. Exclude subtotal, tax, tip, and grand total lines.',
                items: {
                  type: 'object',
                  properties: {
                    label: {
                      type: 'string',
                      description:
                        'Short readable item name (include quantity if > 1, e.g. "2x Tonkotsu Ramen").',
                    },
                    amount: {
                      type: 'number',
                      description:
                        'Line total price for this item as a positive number without currency symbols.',
                    },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = interaction.output_text ?? '';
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
      sendGeminiErrorResponse(res, err, 'Receipt scanning');
    }
  });

  app.post('/api/parse-expense', async (req, res) => {
    const validation = validateParseExpensePayload(req.body);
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
          'Quick expense parsing requires a configured GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { text, friends, tripCurrency, todayIso } = validation.data;
    const friendListSummary = friends
      .map((f) => `- id: "${f.id}", name: "${f.name}"`)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction:
          'You are a structured expense parser for a group travel expense splitter. Parse the user note strictly using the provided traveler list. Never invent amounts that are not stated in the note. If the user writes "yesterday" or a relative date, resolve it against todayIso. If participants are not restricted, include all traveler IDs. For multi-payer notes (e.g. "Maya paid 60 and Liam paid 40"), list each payer in payers and set paidById to the largest payer. Supported currencies: USD, EUR, GBP, JPY, CAD, AUD. Supported categories: lodging, meals, transit, other. Supported splitMode values: equal, weighted, percentage, custom. Put percentage numbers (summing to 100), share weights, or exact currency amounts in shares matching the chosen splitMode.',
        generation_config: {
          thinking_level: 'low',
        },
        input: `Today: ${todayIso}\nTrip currency: ${tripCurrency}\nTravelers:\n${friendListSummary}\n\nExpense note:\n"${text}"`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              description: {
                type: 'string',
                description:
                  'Concise expense title (e.g. "Ferry Tickets", "Izakaya Dinner", "Airport Taxi").',
              },
              amount: {
                type: 'number',
                description:
                  'Total positive amount paid as a decimal number without currency symbols, or 0 if no amount is stated.',
              },
              currency: {
                type: 'string',
                description:
                  '3-letter ISO currency code (USD, EUR, GBP, JPY, CAD, AUD). Default to trip currency if unspecified.',
              },
              category: {
                type: 'string',
                description: 'Best matching category: lodging, meals, transit, or other.',
              },
              date: {
                type: 'string',
                description: 'Expense date formatted as YYYY-MM-DD (resolve relative dates from today).',
              },
              paidById: {
                type: 'string',
                description: 'Exact traveler id of the payer (or largest payer when multiple paid).',
              },
              payers: {
                type: 'array',
                description:
                  'Optional list when multiple travelers paid the bill together. Empty array for a single payer.',
                items: {
                  type: 'object',
                  properties: {
                    friendId: { type: 'string', description: 'Exact traveler id.' },
                    amount: { type: 'number', description: 'Amount this traveler paid.' },
                  },
                },
              },
              participantIds: {
                type: 'array',
                description: 'Exact traveler ids sharing this expense. Include all travelers if unspecified.',
                items: { type: 'string' },
              },
              splitMode: {
                type: 'string',
                description: 'One of: equal, weighted, percentage, custom.',
              },
              shares: {
                type: 'array',
                description:
                  'Per-participant split values when splitMode is percentage, weighted, or custom. Empty array for equal.',
                items: {
                  type: 'object',
                  properties: {
                    friendId: { type: 'string', description: 'Exact traveler id.' },
                    value: {
                      type: 'number',
                      description: 'Percentage (0-100), share weight, or exact currency amount.',
                    },
                  },
                },
              },
              tags: {
                type: 'array',
                description: 'Optional short tags mentioned with # or obvious trip grouping.',
                items: { type: 'string' },
              },
            },
            required: ['description', 'amount', 'currency', 'category', 'date', 'paidById', 'participantIds', 'splitMode'],
          },
        },
      });

      const rawText = interaction.output_text ?? '';
      const parsed = parseQuickExpenseJson(rawText, {
        friends,
        tripCurrency,
        todayIso,
      });

      if (!parsed) {
        res.status(422).json({
          error:
            'Could not find a clear expense description and amount. Try something like "Maya paid $48 ramen for everyone".',
        });
        return;
      }

      res.json({ expense: parsed });
    } catch (err: unknown) {
      sendGeminiErrorResponse(res, err, 'Quick expense parsing');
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
      plugins: [
        {
          name: 'disable-vite-client-ws',
          apply: 'serve',
          transform(code, id) {
            const cleanId = id.split('?')[0];
            if (
              cleanId !== '/@vite/client' &&
              !cleanId.endsWith('/vite/dist/client/client.mjs')
            ) {
              return null;
            }
            const next = code
              .replace(
                'await wsTransport.connect(handlers);',
                'return; /* WebSocket disabled in middleware mode */'
              )
              .replace(
                'wsTransport.send(data);',
                'return; /* WebSocket send disabled */'
              );
            return next !== code ? next : null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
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
