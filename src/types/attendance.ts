export interface AttendanceRecord {
  id: string;
  rowNumber: number;
  cell: string;
  name: string;
  checkedAt: string; // Raw value stored in Google Sheets "출석시간" column
  date: string; // Parsed YYYY-MM-DD
  time: string; // Parsed HH:mm:ss
}

export interface SheetConfig {
  spreadsheetUrl: string;
  webAppUrl: string;
  attendanceSheetName: string;
  canRead: boolean;
  canWrite: boolean;
  cellSheetName: string;
}

export interface SheetDataResponse {
  configured: boolean;
  canWrite: boolean;
  cells: string[];
  records: AttendanceRecord[];
}
