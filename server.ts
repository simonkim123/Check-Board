import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_FILE_PATH = path.resolve(__dirname, '.sheets-config.json');
const DEFAULT_SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1BRgKaYdW0lPEV408mu5OYxj02b9fl6xPHany3WrEX5s/edit?gid=1140470308#gid=1140470308';
const DEFAULT_ATTENDANCE_SHEET_NAME = '출석이력';
const CELL_SHEET_CANDIDATES = ['셀 구분', '셀 이름'];

interface SheetConnectionConfig {
  spreadsheetUrl: string;
  webAppUrl: string;
  attendanceSheetName: string;
}

interface ParsedAttendanceRow {
  id: string;
  rowNumber: number;
  cell: string;
  name: string;
  checkedAt: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm:ss
}

function loadServerConfig(): SheetConnectionConfig {
  let fileCfg: Partial<SheetConnectionConfig> = {};
  try {
    if (fs.existsSync(CONFIG_FILE_PATH)) {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf-8');
      fileCfg = JSON.parse(raw);
    }
  } catch {
    fileCfg = {};
  }

  return {
    spreadsheetUrl:
      fileCfg.spreadsheetUrl ||
      process.env.GOOGLE_SPREADSHEET_URL ||
      DEFAULT_SPREADSHEET_URL,
    webAppUrl:
      fileCfg.webAppUrl || process.env.GOOGLE_SHEETS_WEBAPP_URL || '',
    attendanceSheetName:
      fileCfg.attendanceSheetName || DEFAULT_ATTENDANCE_SHEET_NAME,
  };
}

function saveServerConfig(cfg: SheetConnectionConfig): void {
  fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(cfg, null, 2), 'utf-8');
}

function normalizeSpreadsheetUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('docs.google.com/')) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function extractSpreadsheetId(urlOrId: string): string | null {
  const trimmed = normalizeSpreadsheetUrl(urlOrId);
  if (!trimmed) return null;

  const urlMatch = trimmed.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,80})(?:\/|\?|$|#)/
  );
  if (urlMatch) return urlMatch[1];

  if (/^[a-zA-Z0-9_-]{20,80}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

function extractGidFromUrl(url: string): string | null {
  const match = url.match(/[?&#]gid=(\d+)/);
  return match ? match[1] : null;
}

function validateWebAppUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]{10,160}\/exec(?:\?.*)?$/.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return null;
}

// RFC 4180 compliant CSV parser handling quoted fields and newlines
function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseCheckedAt(raw: string): { date: string; time: string } {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { date: '', time: '' };
  }

  // Format: YYYY-MM-DD HH:mm:ss or YYYY/MM/DD HH:mm:ss or YYYY. MM. DD. HH:mm:ss
  const stdMatch = cleaned.match(
    /^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?\s*(?:(오전|오후|AM|PM)\s*)?(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?$/i
  );
  if (stdMatch) {
    const y = Number(stdMatch[1]);
    const m = Number(stdMatch[2]);
    const d = Number(stdMatch[3]);
    const merPrefix = (stdMatch[4] || '').toUpperCase();
    const merSuffix = (stdMatch[8] || '').toUpperCase();
    const mer = merPrefix || merSuffix;
    let hh = Number(stdMatch[5]);
    const mm = Number(stdMatch[6]);
    const ss = Number(stdMatch[7] || 0);

    if ((mer === '오후' || mer === 'PM') && hh < 12) hh += 12;
    if ((mer === '오전' || mer === 'AM') && hh === 12) hh = 0;

    return {
      date: `${y}-${pad2(m)}-${pad2(d)}`,
      time: `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`,
    };
  }

  // ISO or Date.parse fallback
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      date: `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`,
      time: `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}:${pad2(parsed.getSeconds())}`,
    };
  }

  // Date only fallback: YYYY-MM-DD
  const dateOnly = cleaned.match(/(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})/);
  if (dateOnly) {
    return {
      date: `${dateOnly[1]}-${pad2(Number(dateOnly[2]))}-${pad2(Number(dateOnly[3]))}`,
      time: '00:00:00',
    };
  }

  return { date: '', time: cleaned };
}

function formatNowKst(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = pad2(kst.getUTCMonth() + 1);
  const d = pad2(kst.getUTCDate());
  const hh = pad2(kst.getUTCHours());
  const mm = pad2(kst.getUTCMinutes());
  const ss = pad2(kst.getUTCSeconds());
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

async function fetchFromWebApp(webAppUrl: string): Promise<{
  cells: string[];
  records: ParsedAttendanceRow[];
}> {
  const url = new URL(webAppUrl);
  url.searchParams.set('action', 'all');

  const res = await fetch(url.toString(), {
    method: 'GET',
    redirect: 'follow',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Google Apps Script 응답 오류 (HTTP ${res.status})`);
  }

  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      'Google Apps Script가 JSON을 반환하지 않았습니다. 웹 앱 배포 권한을 "모든 사용자"로 설정했는지 확인해 주세요.'
    );
  }

  if (json.ok === false) {
    throw new Error(json.error || 'Google Sheets 데이터를 불러오지 못했습니다.');
  }

  const cells: string[] = Array.isArray(json.cells)
    ? Array.from(
        new Set(
          json.cells
            .map((c: unknown) => String(c ?? '').trim())
            .filter(Boolean)
        )
      )
    : [];

  const rawRecords: any[] = Array.isArray(json.records) ? json.records : [];
  const records: ParsedAttendanceRow[] = rawRecords
    .map((r, idx) => {
      const cell = String(r.cell ?? '').trim();
      const name = String(r.name ?? '').trim();
      const checkedAt = String(r.checkedAt ?? '').trim();
      const rowNumber = Number(r.rowNumber) || idx + 2;
      const { date, time } = parseCheckedAt(checkedAt);
      return {
        id: `row-${rowNumber}-${cell}-${name}-${checkedAt}`,
        rowNumber,
        cell,
        name,
        checkedAt,
        date,
        time,
      };
    })
    .filter((r) => r.cell && r.name)
    .sort((a, b) => {
      const keyA = `${a.date} ${a.time}`;
      const keyB = `${b.date} ${b.time}`;
      return keyB.localeCompare(keyA);
    });

  return { cells, records };
}

async function fetchCsvText(url: string): Promise<string> {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(
      '구글 시트에 접근할 수 없습니다. 시트 공유 설정을 "링크가 있는 모든 사용자(뷰어)"로 열어주거나 Apps Script URL을 연결해 주세요.'
    );
  }
  const text = await res.text();
  if (text.trim().startsWith('<!DOCTYPE')) {
    throw new Error(
      '비공개 구글 시트입니다. 시트를 "링크가 있는 모든 사용자(뷰어)"로 공유하거나 Apps Script 웹 앱 URL을 연결해 주세요.'
    );
  }
  return text;
}

async function fetchFromPublicSheet(
  spreadsheetId: string,
  spreadsheetUrl: string,
  attendanceSheetName: string
): Promise<{
  cells: string[];
  records: ParsedAttendanceRow[];
}> {
  const attendanceUrl = attendanceSheetName.trim()
    ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(attendanceSheetName.trim())}`
    : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv`;

  const urlGid = extractGidFromUrl(spreadsheetUrl);
  const cellUrls: string[] = [];
  if (urlGid && urlGid !== '0') {
    cellUrls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&gid=${urlGid}`
    );
  }
  for (const candidate of CELL_SHEET_CANDIDATES) {
    cellUrls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(candidate)}`
    );
  }

  const attCsv = await fetchCsvText(attendanceUrl);
  let cellsCsv = '';
  for (const url of cellUrls) {
    try {
      const candidateCsv = await fetchCsvText(url);
      const parsed = parseCsv(candidateCsv);
      const headerCols = (parsed[0] || []).map((c) => c.trim());
      // Avoid fallback to the 3-column attendance sheet ("셀 이름, 이름, 출석시간")
      const isAttendanceSheet =
        headerCols.includes('이름') && headerCols.includes('출석시간');
      if (!isAttendanceSheet && parsed.length > 0) {
        cellsCsv = candidateCsv;
        break;
      }
    } catch {
      // Try next candidate
    }
  }

  const cellRows = cellsCsv ? parseCsv(cellsCsv) : [];
  const cells: string[] = Array.from(
    new Set(
      cellRows
        .slice(1) // Exclude first row header ("셀 이름")
        .map((r) => String(r[0] ?? '').trim())
        .filter(Boolean)
    )
  );

  const attRows = parseCsv(attCsv);
  const records: ParsedAttendanceRow[] = attRows
    .slice(1) // Exclude first row header ("셀 이름, 이름, 출석시간")
    .map((r, idx) => {
      const cell = String(r[0] ?? '').trim();
      const name = String(r[1] ?? '').trim();
      const checkedAt = String(r[2] ?? '').trim();
      const rowNumber = idx + 2;
      const { date, time } = parseCheckedAt(checkedAt);
      return {
        id: `row-${rowNumber}-${cell}-${name}-${checkedAt}`,
        rowNumber,
        cell,
        name,
        checkedAt,
        date,
        time,
      };
    })
    .filter((r) => r.cell && r.name)
    .sort((a, b) => {
      const keyA = `${a.date} ${a.time}`;
      const keyB = `${b.date} ${b.time}`;
      return keyB.localeCompare(keyA);
    });

  return { cells, records };
}

async function createServer() {
  const app = express();
  app.use(express.json());

  // Get current Google Sheets connection status & settings
  app.get('/api/sheets/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = loadServerConfig();
    const spreadsheetId = extractSpreadsheetId(cfg.spreadsheetUrl);
    const hasWebApp = Boolean(validateWebAppUrl(cfg.webAppUrl));

    res.json({
      spreadsheetUrl: cfg.spreadsheetUrl,
      webAppUrl: cfg.webAppUrl,
      attendanceSheetName: cfg.attendanceSheetName,
      canRead: Boolean(hasWebApp || spreadsheetId),
      canWrite: hasWebApp,
      cellSheetName: CELL_SHEET_CANDIDATES[0],
    });
  });

  // Update Google Sheets connection settings (from Admin /?ad page)
  app.post('/api/sheets/config', async (req: Request, res: Response) => {
    const spreadsheetUrl = normalizeSpreadsheetUrl(
      String(req.body?.spreadsheetUrl ?? '')
    );
    const webAppUrl = String(req.body?.webAppUrl ?? '').trim();
    const attendanceSheetName = String(
      req.body?.attendanceSheetName ?? ''
    ).trim();

    if (spreadsheetUrl && !extractSpreadsheetId(spreadsheetUrl)) {
      res.status(400).json({
        error:
          '올바른 Google Sheets 주소를 입력해 주세요. (예: https://docs.google.com/spreadsheets/d/...)',
      });
      return;
    }

    if (webAppUrl && validateWebAppUrl(webAppUrl) === null) {
      res.status(400).json({
        error:
          '올바른 Google Apps Script 웹 앱 URL을 입력해 주세요. (https://script.google.com/macros/s/.../exec)',
      });
      return;
    }

    const nextCfg: SheetConnectionConfig = {
      spreadsheetUrl,
      webAppUrl,
      attendanceSheetName: attendanceSheetName || DEFAULT_ATTENDANCE_SHEET_NAME,
    };

    // Test connection immediately before saving if any URL was provided
    try {
      if (webAppUrl) {
        await fetchFromWebApp(webAppUrl);
      } else if (spreadsheetUrl) {
        const id = extractSpreadsheetId(spreadsheetUrl)!;
        await fetchFromPublicSheet(
          id,
          spreadsheetUrl,
          nextCfg.attendanceSheetName
        );
      }
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || '구글 시트 연결 테스트에 실패했습니다.',
      });
      return;
    }

    saveServerConfig(nextCfg);
    res.json({
      ok: true,
      spreadsheetUrl: nextCfg.spreadsheetUrl,
      webAppUrl: nextCfg.webAppUrl,
      attendanceSheetName: nextCfg.attendanceSheetName,
      canRead: Boolean(webAppUrl || extractSpreadsheetId(spreadsheetUrl)),
      canWrite: Boolean(webAppUrl),
    });
  });

  // Fetch live cell list ("셀 구분"/"셀 이름" sheet A2:A) and attendance records strictly from Google Sheets
  app.get('/api/sheets/data', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = loadServerConfig();
    const validWebApp = validateWebAppUrl(cfg.webAppUrl);
    const spreadsheetId = extractSpreadsheetId(cfg.spreadsheetUrl);

    if (!validWebApp && !spreadsheetId) {
      res.json({
        configured: false,
        canWrite: false,
        cells: [],
        records: [],
      });
      return;
    }

    try {
      const data = validWebApp
        ? await fetchFromWebApp(validWebApp)
        : await fetchFromPublicSheet(
            spreadsheetId!,
            cfg.spreadsheetUrl,
            cfg.attendanceSheetName
          );

      res.json({
        configured: true,
        canWrite: Boolean(validWebApp),
        cells: data.cells,
        records: data.records,
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || '구글 시트 데이터를 불러오는 중 오류가 발생했습니다.',
      });
    }
  });

  // Write attendance check-in directly to Google Sheets (via Apps Script Web App)
  app.post('/api/sheets/checkin', async (req: Request, res: Response) => {
    const cfg = loadServerConfig();
    const validWebApp = validateWebAppUrl(cfg.webAppUrl);

    if (!validWebApp) {
      res.status(400).json({
        error:
          '구글 시트에 출석을 기록하려면 관리자 페이지(/?ad)에서 Google Apps Script 웹 앱 URL을 연결해 주세요.',
      });
      return;
    }

    const cell = String(req.body?.cell ?? '').trim();
    const name = String(req.body?.name ?? '').trim();
    const customDate = String(req.body?.customDate ?? '').trim();

    if (!cell || cell.length > 60) {
      res.status(400).json({ error: '소속 셀을 선택해 주세요.' });
      return;
    }
    if (!name || name.length > 60) {
      res.status(400).json({ error: '이름을 입력해 주세요.' });
      return;
    }

    const nowFormatted = formatNowKst();
    const checkedAt =
      customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate)
        ? `${customDate} ${nowFormatted.slice(11)}`
        : nowFormatted;

    try {
      const scriptRes = await fetch(validWebApp, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'checkin',
          cell,
          name,
          checkedAt,
        }),
      });

      if (!scriptRes.ok) {
        throw new Error(`Google Apps Script 저장 오류 (HTTP ${scriptRes.status})`);
      }

      const text = await scriptRes.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(
          'Apps Script 응답을 해석할 수 없습니다. 배포 설정을 확인해 주세요.'
        );
      }

      if (json.ok === false) {
        throw new Error(json.error || '출석 기록 저장에 실패했습니다.');
      }

      const { date, time } = parseCheckedAt(checkedAt);
      const rowNumber = Number(json.record?.rowNumber) || 2;
      const savedRecord: ParsedAttendanceRow = {
        id: `row-${rowNumber}-${cell}-${name}-${checkedAt}`,
        rowNumber,
        cell,
        name,
        checkedAt,
        date,
        time,
      };

      res.json({ ok: true, record: savedRecord });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || '구글 시트 저장 중 오류가 발생했습니다.',
      });
    }
  });

  // Delete an attendance row from Google Sheets (Admin /?ad)
  app.delete('/api/sheets/record/:rowNumber', async (req: Request, res: Response) => {
    const cfg = loadServerConfig();
    const validWebApp = validateWebAppUrl(cfg.webAppUrl);
    const rowNumber = Number(req.params.rowNumber);

    if (!validWebApp) {
      res.status(400).json({
        error: '기록을 삭제하려면 Apps Script 웹 앱 URL이 연결되어 있어야 합니다.',
      });
      return;
    }

    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      res.status(400).json({ error: '유효하지 않은 행 번호입니다.' });
      return;
    }

    try {
      const scriptRes = await fetch(validWebApp, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'delete',
          rowNumber,
        }),
      });

      if (!scriptRes.ok) {
        throw new Error(`삭제 요청 실패 (HTTP ${scriptRes.status})`);
      }

      res.json({ ok: true });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || '구글 시트 행 삭제 중 오류가 발생했습니다.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Attendance server running on http://0.0.0.0:${PORT}`);
  });
}

createServer();
