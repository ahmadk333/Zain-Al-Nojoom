import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const EXTRACT_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Short 1-sentence summary of what was extracted.' },
    trucks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          plate: { type: 'string' },
          type: { type: 'string' },
          make: { type: 'string' },
          year: { type: 'string' },
          trailer: { type: 'string' },
          status: { type: 'string', enum: ['Active', 'In maintenance', 'Out of service'] },
          istimara: { type: 'string' },
          fahas: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['plate'],
      },
    },
    drivers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          iqama: { type: 'string' },
          nationality: { type: 'string' },
          phone: { type: 'string' },
          licenseNo: { type: 'string' },
          licenseExpiry: { type: 'string' },
          iqamaExpiry: { type: 'string' },
          status: { type: 'string', enum: ['Active', 'On leave', 'Inactive'] },
          notes: { type: 'string' },
        },
        required: ['name'],
      },
    },
    containers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'string' },
          size: { type: 'string' },
          type: { type: 'string' },
          line: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['number'],
      },
    },
    places: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          region: { type: 'string' },
          type: { type: 'string' },
          customerName: { type: 'string' },
          contactPerson: { type: 'string' },
          phone: { type: 'string' },
          address: { type: 'string' },
          mapUrl: { type: 'string' },
          sharedBy: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['name'],
      },
    },
    trips: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tripNo: { type: 'string' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          status: { type: 'string', enum: ['Planned', 'Loaded', 'On the way', 'Delivered', 'Cancelled'] },
          tripType: { type: 'string', enum: ['One-way', 'Round trip'] },
          truckPlate: { type: 'string' },
          driverName: { type: 'string' },
          containerNo: { type: 'string' },
          customer: { type: 'string' },
          cargo: { type: 'string' },
          reference: { type: 'string' },
          fromName: { type: 'string' },
          via: { type: 'string' },
          toName: { type: 'string' },
          distanceKm: { type: 'number' },
          dieselCost: { type: 'number' },
          driverAllowance: { type: 'number' },
          maintenanceCost: { type: 'number' },
          repairCost: { type: 'number' },
          otherExpense: { type: 'number' },
          tripBudget: { type: 'number' },
          saleAmount: { type: 'number' },
          jobNo: { type: 'string' },
          kmOilChange: { type: 'string' },
          secondaryEnabled: { type: 'boolean' },
          secondaryContainerNo: { type: 'string' },
          secondaryCustomer: { type: 'string' },
          secondaryCargo: { type: 'string' },
          secondaryReference: { type: 'string' },
          secondaryFrom: { type: 'string' },
          secondaryTo: { type: 'string' },
          secondarySaleAmount: { type: 'number' },
          secondaryNotes: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['toName'],
      },
    },
    ledger: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['income', 'expense'] },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          category: { type: 'string' },
          title: { type: 'string' },
          party: { type: 'string' },
          reference: { type: 'string' },
          paymentMethod: { type: 'string' },
          amount: { type: 'number' },
          truckPlate: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['type', 'title', 'amount'],
      },
    },
    documents: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: { type: 'string' },
          kind: { type: 'string', enum: ['text', 'link'] },
          url: { type: 'string' },
          textContent: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['title', 'kind'],
      },
    },
  },
  required: ['summary', 'trucks', 'drivers', 'containers', 'places', 'trips', 'ledger', 'documents'],
};

const SYSTEM_INSTRUCTION = `You are a precision data-extraction engine for Zain Al Nojoom Logistics (Saudi Arabia fleet & transport register).
Extract ALL real structured records present in the uploaded file (Excel/CSV sheets, Word document, PDF, or image/screenshot).
Rules:
1. Extract every single valid row — do NOT invent, hallucinate, or summarize rows away.
2. Dates must be YYYY-MM-DD (convert DD/MM/YYYY like 04/11/2026 to 2026-11-04).
3. Numbers must be non-negative numeric values (no currency symbols or commas).
4. Map Arabic/English fleet columns accurately:
   - مشوار / Trip Sale / Freight / Amount = saleAmount
   - ديزل / Diesel = dieselCost
   - Commission / عمولة / Driver Allowance = driverAllowance
   - المصاريف / Expenses / Budget = tripBudget
   - صيانة / Maintenance = maintenanceCost
   - رقم اللوحة / Plate = truckPlate
   - اسم السائق / Driver = driverName
   - رقم الاقامة / Iqama = iqama
   - رقم الهيكل / VIN -> put in truck notes ("VIN: ...")
   - If a trip has a second container or combined/return shipment (e.g., in DN/INV/Ref column like "MRKU7029592 DMM-JED"), set secondaryEnabled: true, secondaryContainerNo, secondaryFrom, secondaryTo, secondaryReference.
   - If a row is a petty cash / fuel / tire / repair / food / oil change / salary / rent / office expense, put it in ledger with type: "expense" (or "income" for payments received/retainers).
   - If there are Google Maps links or customer warehouse addresses/contacts, put them in places.
   - If there are external Google Sheets / archive URLs, put them in documents with kind: "link".
5. Keep notes concise and factual, matching source wording. If a table section is absent, return an empty array for it.`;

function excelBufferToText(buffer: Buffer): string {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const parts: string[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<Array<unknown>>(ws, { header: 1, raw: false, defval: '' });
    const nonEmpty = rows.filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));
    if (nonEmpty.length === 0) continue;
    const csv = nonEmpty
      .slice(0, 600)
      .map((r) => r.map((c) => String(c ?? '').replace(/\s+/g, ' ').trim()).join(' | '))
      .join('\n');
    parts.push(`=== SHEET: ${name} (${nonEmpty.length} rows) ===\n${csv}`);
  }
  return parts.join('\n\n').slice(0, 120000);
}

interface ImportBody {
  fileName?: string;
  mimeType?: string;
  dataBase64?: string;
  existingTrucks?: string[];
  existingDrivers?: string[];
  existingPlaces?: string[];
}

const app = express();
app.use(express.json({ limit: '25mb' }));

app.post('/api/import-document', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Smart file scanning is not configured on this server yet. Excel and CSV files can still be imported offline.',
      });
      return;
    }

    const body = (req.body || {}) as ImportBody;
    const fileName = String(body.fileName || 'upload').slice(0, 200);
    const mimeType = String(body.mimeType || '').toLowerCase();
    const rawBase64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();

    if (!rawBase64) {
      res.status(400).json({ error: 'No file data was provided.' });
      return;
    }

    const ext = path.extname(fileName).toLowerCase();
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length === 0) {
      res.status(400).json({ error: 'Uploaded file appears to be empty.' });
      return;
    }
    if (buffer.length > 18 * 1024 * 1024) {
      res.status(413).json({ error: 'File is too large (max 18 MB). Please split or compress it.' });
      return;
    }

    const contextHint = [
      `File name: ${fileName}`,
      Array.isArray(body.existingTrucks) && body.existingTrucks.length
        ? `Known truck plates: ${body.existingTrucks.slice(0, 50).join(', ')}`
        : '',
      Array.isArray(body.existingDrivers) && body.existingDrivers.length
        ? `Known drivers: ${body.existingDrivers.slice(0, 50).join(', ')}`
        : '',
      Array.isArray(body.existingPlaces) && body.existingPlaces.length
        ? `Known places: ${body.existingPlaces.slice(0, 50).join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    type InputBlock =
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string };

    const input: InputBlock[] = [];

    if (
      ext === '.xlsx' ||
      ext === '.xls' ||
      ext === '.csv' ||
      mimeType.includes('spreadsheet') ||
      mimeType.includes('excel') ||
      mimeType === 'text/csv'
    ) {
      const sheetText = excelBufferToText(buffer);
      if (!sheetText.trim()) {
        res.status(400).json({ error: 'No readable rows were found inside this spreadsheet.' });
        return;
      }
      input.push({
        type: 'text',
        text: `${contextHint}\n\nExtract ALL fleet records from this spreadsheet data:\n\n${sheetText}`,
      });
    } else if (
      ext === '.docx' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || '').trim().slice(0, 120000);
      if (!text) {
        res.status(400).json({ error: 'No readable text was found inside this Word document.' });
        return;
      }
      input.push({
        type: 'text',
        text: `${contextHint}\n\nExtract ALL fleet records from this Word document:\n\n${text}`,
      });
    } else if (ext === '.txt' || ext === '.tsv' || ext === '.json' || mimeType.startsWith('text/')) {
      const text = buffer.toString('utf8').trim().slice(0, 120000);
      if (!text) {
        res.status(400).json({ error: 'This text file is empty.' });
        return;
      }
      input.push({
        type: 'text',
        text: `${contextHint}\n\nExtract ALL fleet records from this text file:\n\n${text}`,
      });
    } else if (ext === '.pdf' || mimeType === 'application/pdf') {
      input.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: rawBase64,
      });
      input.push({
        type: 'text',
        text: `${contextHint}\n\nExtract ALL real trucks, drivers, containers, places/locations (with contact/phone/address/Google Maps URLs), trips (including secondary/combined container legs), petty cash/income/expenses, and external sheet/document links from every page of this PDF.`,
      });
    } else if (
      ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ||
      mimeType.startsWith('image/')
    ) {
      const safeImageMime =
        ext === '.png' || mimeType === 'image/png'
          ? 'image/png'
          : ext === '.webp' || mimeType === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg';
      input.push({
        type: 'image',
        mime_type: safeImageMime,
        data: rawBase64,
      });
      input.push({
        type: 'text',
        text: `${contextHint}\n\nCarefully read every visible table row, plate, driver, container, route, amount, date, address, phone, or link in this image and extract all structured fleet records.`,
      });
    } else {
      res.status(400).json({
        error: 'Unsupported file type. Upload Excel (.xlsx, .xls, .csv), Word (.docx), PDF (.pdf), Image (.png, .jpg, .webp), or Text (.txt).',
      });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: SYSTEM_INSTRUCTION,
      input: input as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EXTRACT_SCHEMA,
      },
      store: false,
    });

    const jsonText = (interaction.output_text || '').trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Could not extract structured data from this file. Please try again.' });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      res.status(502).json({ error: 'Received an unexpected extraction format. Please try again.' });
      return;
    }

    res.json({
      fileName,
      summary: typeof parsed.summary === 'string' ? parsed.summary : 'Extracted fleet records.',
      trucks: Array.isArray(parsed.trucks) ? parsed.trucks : [],
      drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
      containers: Array.isArray(parsed.containers) ? parsed.containers : [],
      places: Array.isArray(parsed.places) ? parsed.places : [],
      trips: Array.isArray(parsed.trips) ? parsed.trips : [],
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
    });
  } catch (err) {
    console.error('Import document error:', err);
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      res.status(429).json({ error: 'Rate limit reached. Please wait a moment and try again.' });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Failed to extract data from file.';
    res.status(500).json({ error: msg });
  }
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* Vite HMR/WS disabled in preview environment */',
                )
                .replace(
                  /send\(payload\)\s*\{\s*this\.transport\.send\(payload\)\.catch\(\(err\)\s*=>\s*\{\s*this\.logger\.error\(err\);\s*\}\);\s*\}/,
                  'send() { /* Vite HMR/WS disabled */ }',
                );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zain Al Nojoom server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
