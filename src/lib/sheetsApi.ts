import {
  AttendanceRecord,
  SheetConfig,
  SheetDataResponse,
} from '../types/attendance';

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatLocalTime(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export function formatKoreanDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${y}년 ${m}월 ${d}일 (${weekdays[dateObj.getDay()]})`;
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${m}/${d} (${weekdays[dateObj.getDay()]})`;
}

export function getRecentDates(days: number, endDateStr?: string): string[] {
  const base = endDateStr
    ? (() => {
        const [y, m, d] = endDateStr.split('-').map(Number);
        return new Date(y, m - 1, d);
      })()
    : new Date();
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(base);
    dt.setDate(base.getDate() - i);
    result.push(formatLocalDate(dt));
  }
  return result;
}

export function shiftDate(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offsetDays);
  return formatLocalDate(dt);
}

export async function fetchSheetConfig(): Promise<SheetConfig> {
  const res = await fetch('/api/sheets/config', { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || '시트 설정을 불러오지 못했습니다.');
  }
  return data;
}

export async function saveSheetConfig(payload: {
  spreadsheetUrl: string;
  webAppUrl: string;
  attendanceSheetName: string;
}): Promise<SheetConfig> {
  const res = await fetch('/api/sheets/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || '구글 시트 연결 설정에 실패했습니다.');
  }
  return data;
}

export async function fetchSheetData(): Promise<SheetDataResponse> {
  const res = await fetch('/api/sheets/data', { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || '구글 시트 데이터를 불러오지 못했습니다.');
  }
  return data;
}

export async function submitCheckIn(payload: {
  cell: string;
  name: string;
  customDate?: string;
}): Promise<AttendanceRecord> {
  const res = await fetch('/api/sheets/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || '구글 시트 저장에 실패했습니다.');
  }
  return data.record;
}

export async function deleteSheetRecord(rowNumber: number): Promise<void> {
  const res = await fetch(`/api/sheets/record/${rowNumber}`, {
    method: 'DELETE',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || '기록 삭제에 실패했습니다.');
  }
}

export function exportRecordsToCsv(
  records: AttendanceRecord[],
  filenamePrefix = 'cell-attendance'
): void {
  const headers = ['셀 이름', '이름', '출석시간'];
  const escapeCsv = (value: string) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) =>
    [r.cell, r.name, r.checkedAt].map(escapeCsv).join(',')
  );

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${formatLocalDate()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const APPS_SCRIPT_TEMPLATE = `const CELL_SHEET_NAMES = ['셀 구분', '셀 이름'];
const ATTENDANCE_SHEET_NAME = '출석이력';

function getCellSheet(ss) {
  for (var i = 0; i < CELL_SHEET_NAMES.length; i++) {
    var sheet = ss.getSheetByName(CELL_SHEET_NAMES[i]);
    if (sheet) return sheet;
  }
  return null;
}

function getAttendanceSheet(ss) {
  var named = ss.getSheetByName(ATTENDANCE_SHEET_NAME);
  if (named) return named;
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (CELL_SHEET_NAMES.indexOf(sheets[i].getName()) === -1) {
      return sheets[i];
    }
  }
  return sheets[0];
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'all';
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var cellSheet = getCellSheet(ss);
  var cells = [];
  if (cellSheet && cellSheet.getLastRow() >= 2) {
    cells = cellSheet
      .getRange(2, 1, cellSheet.getLastRow() - 1, 1)
      .getValues()
      .map(function(r) { return String(r[0] || '').trim(); })
      .filter(Boolean);
  }

  if (action === 'cells') {
    return jsonResponse({ ok: true, cells: cells });
  }

  var attSheet = getAttendanceSheet(ss);
  var records = [];
  if (attSheet && attSheet.getLastRow() >= 2) {
    var values = attSheet.getRange(2, 1, attSheet.getLastRow() - 1, 3).getDisplayValues();
    records = values
      .map(function(row, idx) {
        return {
          rowNumber: idx + 2,
          cell: String(row[0] || '').trim(),
          name: String(row[1] || '').trim(),
          checkedAt: String(row[2] || '').trim(),
        };
      })
      .filter(function(r) { return r.cell || r.name; });
  }

  return jsonResponse({ ok: true, cells: cells, records: records });
}

function doPost(e) {
  var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var attSheet = getAttendanceSheet(ss);

  if (body.action === 'delete' && Number(body.rowNumber) >= 2) {
    attSheet.deleteRow(Number(body.rowNumber));
    return jsonResponse({ ok: true });
  }

  var cell = String(body.cell || '').trim();
  var name = String(body.name || '').trim();
  var checkedAt = String(body.checkedAt || '').trim();

  if (!cell || !name) {
    return jsonResponse({ ok: false, error: '셀 이름과 이름을 입력해 주세요.' });
  }

  attSheet.appendRow([cell, name, checkedAt]);
  var rowNumber = attSheet.getLastRow();
  return jsonResponse({
    ok: true,
    record: { rowNumber: rowNumber, cell: cell, name: name, checkedAt: checkedAt }
  });
}`;
