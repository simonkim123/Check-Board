import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';
import { AttendanceRecord, SheetConfig } from '../types/attendance';
import {
  APPS_SCRIPT_TEMPLATE,
  deleteSheetRecord,
  exportRecordsToCsv,
  fetchSheetConfig,
  formatKoreanDate,
  formatLocalDate,
  formatShortDate,
  getRecentDates,
  saveSheetConfig,
  shiftDate,
  submitCheckIn,
} from '../lib/sheetsApi';
import { DailyChartPoint, DailyTrendChart } from './DailyTrendChart';
import { SanctuaryMark } from './SanctuaryMark';

const YOUTH_LOUNGE_IMAGE =
  '/src/assets/images/youth_lounge_bright_1798035639191.jpg';

type DashboardViewMode = 'overall' | 'by-cell';

interface AdminDashboardProps {
  configured: boolean;
  canWrite: boolean;
  loading: boolean;
  loadError: string | null;
  cells: string[];
  records: AttendanceRecord[];
  onRefresh: () => Promise<void>;
}

function getKoreanWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return weekdays[new Date(y, m - 1, d).getDay()];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  configured,
  canWrite,
  loading,
  loadError,
  cells,
  records,
  onRefresh,
}) => {
  const todayStr = formatLocalDate();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<DashboardViewMode>('overall');
  const [selectedCellFilter, setSelectedCellFilter] = useState<string>('ALL');
  const [trendRange, setTrendRange] = useState<7 | 14>(7);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bannerImgFailed, setBannerImgFailed] = useState<boolean>(false);

  const [showSettings, setShowSettings] = useState<boolean>(!configured);
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(null);
  const [spreadsheetUrlInput, setSpreadsheetUrlInput] = useState<string>('');
  const [webAppUrlInput, setWebAppUrlInput] = useState<string>('');
  const [attendanceSheetNameInput, setAttendanceSheetNameInput] =
    useState<string>('');
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [showScriptCode, setShowScriptCode] = useState<boolean>(false);

  const [showManualForm, setShowManualForm] = useState<boolean>(false);
  const [manualCell, setManualCell] = useState<string>('');
  const [manualName, setManualName] = useState<string>('');
  const [addingManual, setAddingManual] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingRow, setDeletingRow] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  useEffect(() => {
    fetchSheetConfig()
      .then((cfg) => {
        setSheetConfig(cfg);
        setSpreadsheetUrlInput(cfg.spreadsheetUrl);
        setWebAppUrlInput(cfg.webAppUrl);
        setAttendanceSheetNameInput(cfg.attendanceSheetName);
        if (!cfg.canRead) {
          setShowSettings(true);
        }
      })
      .catch(() => {
        // Ignore initial config read error
      });
  }, []);

  useEffect(() => {
    if (!manualCell && cells.length > 0) {
      setManualCell(cells[0]);
    }
  }, [cells, manualCell]);

  const allCellNames = useMemo(() => {
    const set = new Set<string>(cells);
    records.forEach((r) => {
      if (r.cell.trim()) set.add(r.cell.trim());
    });
    return Array.from(set);
  }, [cells, records]);

  const activeCellScope =
    viewMode === 'by-cell' && selectedCellFilter !== 'ALL'
      ? selectedCellFilter
      : null;

  const scopedRecords = useMemo(() => {
    if (!activeCellScope) return records;
    return records.filter((r) => r.cell === activeCellScope);
  }, [records, activeCellScope]);

  const selectedDateRecords = useMemo(
    () =>
      scopedRecords
        .filter((r) => r.date === selectedDate)
        .sort((a, b) => b.time.localeCompare(a.time)),
    [scopedRecords, selectedDate]
  );

  const prevDateStr = shiftDate(selectedDate, -1);
  const prevDateCount = useMemo(
    () => scopedRecords.filter((r) => r.date === prevDateStr).length,
    [scopedRecords, prevDateStr]
  );

  const recentDates = useMemo(
    () => getRecentDates(trendRange, selectedDate),
    [trendRange, selectedDate]
  );

  const recent7Dates = useMemo(
    () => getRecentDates(7, selectedDate),
    [selectedDate]
  );

  const mobileQuickDates = useMemo(() => getRecentDates(7, todayStr), [todayStr]);

  const trendData: DailyChartPoint[] = useMemo(
    () =>
      recentDates.map((date) => ({
        date,
        count: scopedRecords.filter((r) => r.date === date).length,
      })),
    [recentDates, scopedRecords]
  );

  const sevenDayStats = useMemo(() => {
    const dateSet = new Set(recent7Dates);
    const matched = scopedRecords.filter((r) => dateSet.has(r.date));
    const uniquePeople = new Set(matched.map((r) => `${r.cell}::${r.name}`));
    return {
      total: matched.length,
      avg: (matched.length / 7).toFixed(1),
      uniqueCount: uniquePeople.size,
    };
  }, [recent7Dates, scopedRecords]);

  const cellBreakdown = useMemo(() => {
    return allCellNames.map((cellName) => {
      const dayRecords = records.filter(
        (r) => r.date === selectedDate && r.cell === cellName
      );
      const dailyCounts = recent7Dates.map(
        (d) => records.filter((r) => r.date === d && r.cell === cellName).length
      );
      const sevenDayTotal = dailyCounts.reduce((acc, v) => acc + v, 0);
      const sortedTimes = dayRecords.map((r) => r.time).filter(Boolean).sort();

      return {
        cellName,
        todayCount: dayRecords.length,
        dailyCounts,
        sevenDayTotal,
        sevenDayAvg: (sevenDayTotal / 7).toFixed(1),
        earliestTime: sortedTimes[0] ?? '—',
        latestTime: sortedTimes[sortedTimes.length - 1] ?? '—',
      };
    });
  }, [allCellNames, records, selectedDate, recent7Dates]);

  const cellMemberMatrix = useMemo(() => {
    if (!activeCellScope) return [];
    const dateSet = new Set(recent7Dates);
    const cellRecent = records.filter(
      (r) => r.cell === activeCellScope && dateSet.has(r.date)
    );
    const memberMap = new Map<string, Set<string>>();
    cellRecent.forEach((r) => {
      if (!memberMap.has(r.name)) memberMap.set(r.name, new Set());
      memberMap.get(r.name)!.add(r.date);
    });

    return Array.from(memberMap.entries())
      .map(([name, attendedDates]) => ({
        name,
        attendedDates,
        count: attendedDates.size,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  }, [activeCellScope, recent7Dates, records]);

  const filteredTableRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedDateRecords.filter((r) => {
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) || r.cell.toLowerCase().includes(q)
      );
    });
  }, [selectedDateRecords, searchQuery]);

  const activeCellsCount = cellBreakdown.filter((c) => c.todayCount > 0).length;
  const deltaFromPrev = selectedDateRecords.length - prevDateCount;
  const maxCellCountOnSelectedDate = Math.max(
    1,
    ...cellBreakdown.map((c) => c.todayCount)
  );

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigError(null);
    setConfigSuccess(null);
    setSavingConfig(true);
    try {
      const updated = await saveSheetConfig({
        spreadsheetUrl: spreadsheetUrlInput.trim(),
        webAppUrl: webAppUrlInput.trim(),
        attendanceSheetName: attendanceSheetNameInput.trim(),
      });
      setSheetConfig(updated);
      setConfigSuccess('구글 시트가 정상적으로 연결되었습니다.');
      await onRefresh();
      if (updated.canRead) {
        setShowSettings(false);
      }
    } catch (err: any) {
      setConfigError(err?.message || '구글 시트 연결에 실패했습니다.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      setCopiedScript(false);
    }
  };

  const handleCopyCheckInUrl = async () => {
    const checkInUrl = `${window.location.origin}${window.location.pathname}`;
    try {
      await navigator.clipboard.writeText(checkInUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const targetCell = (activeCellScope || manualCell).trim();
    const targetName = manualName.trim();
    if (!targetCell || !targetName) return;

    setAddingManual(true);
    try {
      await submitCheckIn({
        cell: targetCell,
        name: targetName,
        customDate: selectedDate,
      });
      setManualName('');
      setShowManualForm(false);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || '출석 추가에 실패했습니다.');
    } finally {
      setAddingManual(false);
    }
  };

  const handleDeleteRow = async (rowNumber: number) => {
    setActionError(null);
    setDeletingRow(rowNumber);
    try {
      await deleteSheetRecord(rowNumber);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || '기록 삭제에 실패했습니다.');
    } finally {
      setDeletingRow(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F8FF] pb-24 text-[#0F172A] lg:pb-12">
      {/* Desktop Sticky 3-Zone Top Bar (lg+) */}
      <header className="hidden border-b border-[#E2E8F5] bg-white/92 backdrop-blur-md lg:sticky lg:top-0 lg:z-30 lg:block">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2563EB] text-white">
              <SanctuaryMark className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
              청년부 출석 관리
            </span>
          </div>

          <nav
            aria-label="대시보드 메뉴"
            className="flex items-center gap-7 text-sm font-semibold"
          >
            <button
              type="button"
              onClick={() => {
                setViewMode('overall');
                setShowSettings(false);
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'overall' && !showSettings
                  ? 'border-b-2 border-[#2563EB] text-[#2563EB]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              전체 현황
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('by-cell');
                setShowSettings(false);
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'by-cell' && !showSettings
                  ? 'border-b-2 border-[#2563EB] text-[#2563EB]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              셀별 현황
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showSettings
                  ? 'border-b-2 border-[#2563EB] text-[#2563EB]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              시트 연결 설정
            </button>
          </nav>

          <a
            href={window.location.pathname || '/'}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_18px_-8px_rgba(37,99,235,0.65)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
          >
            출석체크 화면
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </header>

      {/* Mobile Non-Sticky Compact Top Bar (< lg) */}
      <header className="flex h-14 items-center justify-between border-b border-[#E2E8F5] bg-white px-4 pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563EB] text-white">
            <SanctuaryMark className="h-3.5 w-3.5" />
          </span>
          <span className="font-display text-base font-bold tracking-tight text-[#0F172A]">
            청년부 출석 관리
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onRefresh()}
            disabled={loading}
            aria-label="구글 시트 새로고침"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#475569] active:bg-[#EFF6FF] cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin text-[#2563EB]' : ''}`}
            />
          </button>
          <a
            href={window.location.pathname || '/'}
            className="inline-flex h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-[#2563EB] active:bg-[#EFF6FF] whitespace-nowrap shrink-0"
          >
            체크인
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8">
        {/* Bright Youth Fellowship Banner */}
        <section className="relative mb-5 overflow-hidden rounded-3xl border border-[#D8E4FA] bg-[#1E3A8A] shadow-[0_22px_50px_-28px_rgba(37,99,235,0.4)] lg:mb-7">
          {!bannerImgFailed ? (
            <img
              src={YOUTH_LOUNGE_IMAGE}
              alt="햇살이 비추는 청년부 카페 라운지"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#0EA5E9]" />
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0B1736]/90 via-[#0B1736]/70 to-[#0B1736]/35"
          />

          <div className="relative z-10 flex flex-col gap-4 p-5 sm:p-7 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#93C5FD]">
                <span>YOUTH CELL DASHBOARD</span>
                <span aria-hidden="true">·</span>
                <span className="text-white/90">
                  {configured
                    ? canWrite
                      ? '시트 읽기/쓰기 연결됨'
                      : '시트 읽기 전용'
                    : '시트 미연결'}
                </span>
                {sheetConfig?.spreadsheetUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={sheetConfig.spreadsheetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-white underline decoration-[#93C5FD]/70 underline-offset-4 hover:text-[#BFDBFE]"
                    >
                      시트 열기
                    </a>
                  </>
                )}
              </div>

              <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {viewMode === 'overall'
                  ? '전체 출석 현황'
                  : activeCellScope
                    ? `${activeCellScope} 출석 현황`
                    : '셀별 출석 현황'}
              </h1>
              <p className="mt-1 text-xs font-medium text-white/80 sm:text-sm">
                {formatKoreanDate(selectedDate)}
              </p>
            </div>

            {/* Desktop Date Controls */}
            <div className="hidden flex-wrap items-center gap-2.5 lg:flex">
              <div className="inline-flex items-center rounded-2xl border border-white/25 bg-white/95 text-[#0F172A]">
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
                  aria-label="이전 날짜"
                  className="flex h-10 w-10 items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <label className="relative flex items-center gap-1.5 border-x border-[#E2E8F5] px-3 py-1.5">
                  <Calendar
                    className="h-3.5 w-3.5 text-[#2563EB]"
                    aria-hidden="true"
                  />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                    className="bg-transparent font-mono text-xs font-semibold text-[#0F172A] tabular-nums focus:outline-none cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
                  aria-label="다음 날짜"
                  className="flex h-10 w-10 items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="h-10 rounded-2xl border border-white/30 bg-white/15 px-3.5 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap cursor-pointer"
                >
                  오늘
                </button>
              )}

              <button
                type="button"
                onClick={() => onRefresh()}
                disabled={loading}
                className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-white/30 bg-white/15 px-3.5 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#93C5FD] ${loading ? 'animate-spin' : ''}`}
                />
                새로고침
              </button>
            </div>
          </div>
        </section>

        {/* Mobile Thumb-Friendly 7-Day Horizontal Date Carousel (< lg) */}
        <div className="mb-5 lg:hidden">
          <div className="flex items-center gap-2">
            <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto py-0.5">
              {mobileQuickDates.map((d) => {
                const isSelected = d === selectedDate;
                const dayNum = Number(d.slice(8));
                const weekday = getKoreanWeekday(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDate(d)}
                    className={`flex min-h-[56px] min-w-[50px] shrink-0 flex-col items-center justify-center rounded-2xl border px-2.5 py-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-[0_10px_22px_-10px_rgba(37,99,235,0.75)]'
                        : 'border-[#E2E8F5] bg-white text-[#334155] active:bg-[#EFF6FF]'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-semibold ${
                        isSelected ? 'text-[#BFDBFE]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {weekday}
                    </span>
                    <span className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                      {dayNum}
                    </span>
                  </button>
                );
              })}
            </div>

            <label
              aria-label="다른 날짜 선택"
              className="relative flex h-[56px] w-[50px] shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-[#E2E8F5] bg-white text-[#2563EB] active:bg-[#EFF6FF]"
            >
              <Calendar className="h-4 w-4" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>
        </div>

        {/* Google Sheets Connection Panel */}
        {showSettings && (
          <section className="mb-6 rounded-3xl border border-[#E2E8F5] bg-white p-5 shadow-[0_8px_30px_-18px_rgba(37,99,235,0.12)] sm:p-6 animate-reveal">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEF2F9] pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  구글 시트 연결 설정
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#52607A]">
                  브라우저 저장소 없이 구글 시트만 직접 읽고 씁니다. 셀 목록은{' '}
                  <strong className="font-semibold text-[#0F172A]">
                    셀 구분
                  </strong>{' '}
                  시트의 A열(2행부터)을 자동으로 불러옵니다.
                </p>
              </div>
              {configured && (
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="min-h-[36px] px-2 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  닫기
                </button>
              )}
            </div>

            <form onSubmit={handleSaveConfig} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label
                    htmlFor="spreadsheet-url"
                    className="block text-xs font-bold text-[#334155]"
                  >
                    구글 시트 주소 (읽기 연동)
                  </label>
                  <input
                    id="spreadsheet-url"
                    type="url"
                    value={spreadsheetUrlInput}
                    onChange={(e) => setSpreadsheetUrlInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[#DCE4F2] bg-[#F8FAFF] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="webapp-url"
                    className="block text-xs font-bold text-[#334155]"
                  >
                    Google Apps Script 웹 앱 URL (읽기 + 출석 저장)
                  </label>
                  <input
                    id="webapp-url"
                    type="url"
                    value={webAppUrlInput}
                    onChange={(e) => setWebAppUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[#DCE4F2] bg-[#F8FAFF] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-w-sm">
                <label
                  htmlFor="attendance-sheet-name"
                  className="block text-xs font-bold text-[#334155]"
                >
                  출석 기록 시트 탭 이름
                </label>
                <input
                  id="attendance-sheet-name"
                  type="text"
                  value={attendanceSheetNameInput}
                  onChange={(e) => setAttendanceSheetNameInput(e.target.value)}
                  placeholder="출석이력"
                  className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#DCE4F2] bg-[#F8FAFF] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              {configError && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {configError}
                </p>
              )}
              {configSuccess && (
                <p className="text-xs font-semibold text-emerald-700">
                  {configSuccess}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EEF2F9] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScriptCode((v) => !v)}
                    className="min-h-[44px] rounded-xl border border-[#DCE4F2] bg-white px-3.5 text-xs font-semibold text-[#334155] hover:bg-[#F5F8FF] cursor-pointer"
                  >
                    {showScriptCode ? '코드 숨기기' : 'Apps Script 코드 보기'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3.5 text-xs font-semibold text-[#334155] hover:bg-[#F5F8FF] cursor-pointer"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        복사됨
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
                        코드 복사
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-5 text-xs font-bold text-white transition-colors hover:bg-[#1D4ED8] disabled:bg-[#CBD5E1] sm:w-auto cursor-pointer"
                >
                  {savingConfig ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      연결 확인 중...
                    </>
                  ) : (
                    '연결 테스트 및 저장'
                  )}
                </button>
              </div>
            </form>

            {showScriptCode && (
              <div className="mt-4 border-t border-[#EEF2F9] pt-4">
                <p className="mb-2 text-xs leading-relaxed text-[#52607A]">
                  구글 시트 상단 메뉴에서{' '}
                  <strong className="font-semibold text-[#0F172A]">
                    확장 프로그램 &gt; Apps Script
                  </strong>
                  를 열고 아래 코드를 붙여넣은 뒤,{' '}
                  <strong className="font-semibold text-[#0F172A]">
                    배포 &gt; 새 배포 &gt; 웹 앱 (액세스 권한: 모든 사용자)
                  </strong>
                  으로 배포한 URL을 위 입력란에 붙여넣으세요.
                </p>
                <pre className="max-h-64 overflow-auto rounded-2xl border border-[#E2E8F5] bg-[#F5F8FF] p-4 font-mono text-xs leading-relaxed text-[#1E293B]">
                  {APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>
            )}
          </section>
        )}

        {/* Error banner */}
        {(loadError || actionError) && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{actionError || loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                onRefresh();
              }}
              className="min-h-[36px] rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 cursor-pointer"
            >
              새로고침
            </button>
          </div>
        )}

        {/* Sub-toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {viewMode === 'by-cell' ? (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCellFilter('ALL')}
                className={`min-h-[42px] shrink-0 rounded-2xl px-4 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  selectedCellFilter === 'ALL'
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-[#E2E8F5] bg-white text-[#475569] hover:bg-[#EFF6FF]'
                }`}
              >
                전체 셀 비교
              </button>
              {allCellNames.map((cellName) => (
                <button
                  key={cellName}
                  type="button"
                  onClick={() => setSelectedCellFilter(cellName)}
                  className={`min-h-[42px] shrink-0 rounded-2xl px-4 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCellFilter === cellName
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[#E2E8F5] bg-white text-[#475569] hover:bg-[#EFF6FF]'
                  }`}
                >
                  {cellName}
                </button>
              ))}
            </div>
          ) : (
            <div className="hidden items-center gap-2 text-xs font-medium text-[#64748B] sm:flex">
              <span>등록 셀 {allCellNames.length}개</span>
              <span aria-hidden="true">·</span>
              <span>구글 시트 실시간 조회</span>
            </div>
          )}

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={handleCopyCheckInUrl}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-[#E2E8F5] bg-white px-3.5 text-xs font-semibold text-[#334155] hover:bg-[#EFF6FF] whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  주소 복사됨
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-[#2563EB]" />
                  체크인 링크
                </>
              )}
            </button>

            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  if (activeCellScope) setManualCell(activeCellScope);
                  setShowManualForm((v) => !v);
                }}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-[#E2E8F5] bg-white px-3.5 text-xs font-semibold text-[#334155] hover:bg-[#EFF6FF] whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#2563EB]" />
                수동 등록
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                exportRecordsToCsv(
                  activeCellScope ? scopedRecords : records,
                  activeCellScope
                    ? `attendance-${activeCellScope}`
                    : 'attendance-all'
                )
              }
              disabled={records.length === 0}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#0F172A] px-4 text-xs font-bold text-white hover:bg-[#1E293B] disabled:bg-[#CBD5E1] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              CSV 내보내기
            </button>
          </div>
        </div>

        {/* Manual Registration Form */}
        {showManualForm && canWrite && (
          <form
            onSubmit={handleManualAdd}
            className="mt-4 flex flex-col gap-3 rounded-3xl border border-[#E2E8F5] bg-white p-4 sm:flex-row sm:flex-wrap sm:items-end"
          >
            <div>
              <label className="block text-xs font-bold text-[#475569]">
                셀 이름
              </label>
              <select
                value={activeCellScope || manualCell}
                disabled={!!activeCellScope}
                onChange={(e) => setManualCell(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFF] px-3 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none disabled:bg-[#F1F5F9] sm:w-auto"
              >
                {allCellNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 sm:max-w-[220px]">
              <label className="block text-xs font-bold text-[#475569]">
                이름 ({selectedDate})
              </label>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="출석자 이름"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFF] px-3 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                required
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={addingManual}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2563EB] px-4 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:bg-[#CBD5E1] whitespace-nowrap sm:flex-none cursor-pointer"
              >
                {addingManual ? '저장 중...' : '시트에 추가'}
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="min-h-[44px] px-3 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                닫기
              </button>
            </div>
          </form>
        )}

        {/* 2x2 Mobile / 4-Column Desktop KPI Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-3xl bg-[#2563EB] p-5 text-white shadow-[0_14px_32px_-16px_rgba(37,99,235,0.65)]">
            <p className="text-xs font-semibold text-[#BFDBFE]">
              선택일 출석 인원
            </p>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="font-mono text-3xl font-bold tabular-nums">
                {loading ? '-' : selectedDateRecords.length}
              </span>
              <span className="text-xs text-[#DBEAFE]">명</span>
            </div>
            <p className="mt-1.5 text-xs text-[#DBEAFE] tabular-nums">
              전일 대비{' '}
              <span className="font-bold text-white">
                {deltaFromPrev > 0
                  ? `+${deltaFromPrev}명`
                  : deltaFromPrev < 0
                    ? `${deltaFromPrev}명`
                    : '변동 없음'}
              </span>
            </p>
          </div>

          <div className="rounded-3xl border border-[#E2E8F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#64748B]">
              {activeCellScope ? '7일 참여 인원' : '참여 셀 현황'}
            </p>
            <div className="mt-2 flex items-baseline gap-1">
              {activeCellScope ? (
                <>
                  <span className="font-mono text-3xl font-bold text-[#0F172A] tabular-nums">
                    {loading ? '-' : sevenDayStats.uniqueCount}
                  </span>
                  <span className="text-xs text-[#64748B]">명</span>
                </>
              ) : (
                <>
                  <span className="font-mono text-3xl font-bold text-[#0F172A] tabular-nums">
                    {loading ? '-' : activeCellsCount}
                  </span>
                  <span className="font-mono text-xs text-[#64748B] tabular-nums">
                    / {allCellNames.length}셀
                  </span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-xs text-[#64748B]">
              {activeCellScope ? '중복 제외 인원' : '선택일 참여 셀'}
            </p>
          </div>

          <div className="rounded-3xl border border-[#E2E8F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#64748B]">최근 7일 일평균</p>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="font-mono text-3xl font-bold text-[#0F172A] tabular-nums">
                {loading ? '-' : sevenDayStats.avg}
              </span>
              <span className="text-xs text-[#64748B]">명</span>
            </div>
            <p className="mt-1.5 font-mono text-xs text-[#64748B] tabular-nums">
              7일 누적 {sevenDayStats.total}건
            </p>
          </div>

          <div className="rounded-3xl border border-[#E2E8F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#64748B]">전체 누적 출석</p>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="font-mono text-3xl font-bold text-[#0F172A] tabular-nums">
                {loading ? '-' : scopedRecords.length}
              </span>
              <span className="text-xs text-[#64748B]">건</span>
            </div>
            <p className="mt-1.5 text-xs text-[#64748B]">구글 시트 전체</p>
          </div>
        </div>

        {/* Main Analytics Area */}
        {viewMode === 'overall' ? (
          <div className="mt-5 grid grid-cols-1 gap-5 lg:mt-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="mb-3 flex items-center justify-end">
                <div className="inline-flex rounded-2xl border border-[#E2E8F5] bg-[#EAF0FB] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setTrendRange(7)}
                    className={`min-h-[34px] rounded-xl px-3.5 font-semibold cursor-pointer ${
                      trendRange === 7
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    최근 7일
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrendRange(14)}
                    className={`min-h-[34px] rounded-xl px-3.5 font-semibold cursor-pointer ${
                      trendRange === 14
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    최근 14일
                  </button>
                </div>
              </div>

              <DailyTrendChart
                data={trendData}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                title="일별 전체 출석 추이"
                subtitle={`${recentDates[0]} ~ ${recentDates[recentDates.length - 1]}`}
              />
            </div>

            <div className="rounded-3xl border border-[#E2E8F5] bg-white p-5 sm:p-6 lg:col-span-4 lg:mt-12">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  선택일 셀별 요약
                </h2>
                <button
                  type="button"
                  onClick={() => setViewMode('by-cell')}
                  className="min-h-[36px] px-2 text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                >
                  셀별 비교
                </button>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                셀을 탭하면 해당 셀 상세 현황을 봅니다
              </p>

              {cellBreakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#64748B]">
                  불러온 셀 데이터가 없습니다.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#EEF2F9]">
                  {cellBreakdown.map((item) => {
                    const widthPct = Math.round(
                      (item.todayCount / maxCellCountOnSelectedDate) * 100
                    );
                    return (
                      <button
                        key={item.cellName}
                        type="button"
                        onClick={() => {
                          setViewMode('by-cell');
                          setSelectedCellFilter(item.cellName);
                        }}
                        className="block min-h-[58px] w-full py-3 text-left transition-colors active:bg-[#F5F8FF] hover:bg-[#F5F8FF] cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-[#0F172A]">
                            {item.cellName}
                          </span>
                          <span className="font-mono text-sm font-bold text-[#2563EB] tabular-nums">
                            {item.todayCount}명
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EAF0FB]">
                          <div
                            className="h-full rounded-full bg-[#2563EB]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : activeCellScope ? (
          <div className="mt-5 grid grid-cols-1 gap-5 lg:mt-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <DailyTrendChart
                data={trendData}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                title={`${activeCellScope} 일별 출석 추이`}
                subtitle={`최근 ${trendRange}일 출석 기록`}
              />
            </div>

            <div className="rounded-3xl border border-[#E2E8F5] bg-white p-5 sm:p-6 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                최근 7일 셀원별 출석표
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {activeCellScope} 최근 7일 출석 기록 기준
              </p>

              {cellMemberMatrix.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#64748B]">
                  최근 7일간 출석 기록이 없습니다.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F5] text-[#64748B]">
                        <th className="py-2.5 pr-2 font-semibold">이름</th>
                        {recent7Dates.map((d) => (
                          <th
                            key={d}
                            className={`px-1 py-2.5 text-center font-mono font-semibold tabular-nums ${
                              d === selectedDate ? 'text-[#2563EB]' : ''
                            }`}
                          >
                            {d.slice(8)}
                          </th>
                        ))}
                        <th className="py-2.5 pl-2 text-right font-semibold">
                          횟수
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F9]">
                      {cellMemberMatrix.map((m) => (
                        <tr key={m.name} className="hover:bg-[#F5F8FF]">
                          <td className="py-3 pr-2 font-semibold text-[#0F172A] whitespace-nowrap">
                            {m.name}
                          </td>
                          {recent7Dates.map((d) => (
                            <td key={d} className="px-1 py-3 text-center">
                              {m.attendedDates.has(d) ? (
                                <span
                                  className="font-bold text-emerald-600"
                                  aria-label="출석"
                                >
                                  ✓
                                </span>
                              ) : (
                                <span
                                  className="text-[#CBD5E1]"
                                  aria-label="미출석"
                                >
                                  -
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="py-3 pl-2 text-right font-mono font-bold text-[#2563EB] tabular-nums">
                            {m.count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 lg:mt-6">
            {/* Mobile Cell Comparison Cards (< md) */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {cellBreakdown.length === 0 ? (
                <div className="rounded-3xl border border-[#E2E8F5] bg-white p-8 text-center text-sm text-[#64748B]">
                  연결된 구글 시트에 셀 데이터가 없습니다.
                </div>
              ) : (
                cellBreakdown.map((row) => {
                  const maxDaily = Math.max(1, ...row.dailyCounts);
                  return (
                    <button
                      key={row.cellName}
                      type="button"
                      onClick={() => setSelectedCellFilter(row.cellName)}
                      className="block w-full rounded-3xl border border-[#E2E8F5] bg-white p-5 text-left transition-transform active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-display text-lg font-bold text-[#0F172A]">
                            {row.cellName}
                          </h3>
                          <p className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
                            7일 평균 {row.sevenDayAvg}명 · 누적 {row.sevenDayTotal}건
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-2xl font-bold text-[#2563EB] tabular-nums">
                            {row.todayCount}
                          </span>
                          <span className="ml-0.5 text-xs text-[#64748B]">
                            명
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-7 items-end gap-1.5 border-t border-[#EEF2F9] pt-3.5">
                        {row.dailyCounts.map((cnt, idx) => {
                          const d = recent7Dates[idx];
                          const isSel = d === selectedDate;
                          const pct = Math.max(
                            16,
                            Math.round((cnt / maxDaily) * 100)
                          );
                          return (
                            <div
                              key={d}
                              className="flex flex-col items-center gap-1"
                            >
                              <div className="flex h-8 w-full items-end justify-center">
                                <div
                                  className={`w-3.5 rounded-t-md ${
                                    isSel
                                      ? 'bg-[#2563EB]'
                                      : cnt > 0
                                        ? 'bg-[#93C5FD]'
                                        : 'bg-[#E8EEF8]'
                                  }`}
                                  style={{ height: `${cnt > 0 ? pct : 14}%` }}
                                />
                              </div>
                              <span
                                className={`font-mono text-[10px] tabular-nums ${
                                  isSel
                                    ? 'font-bold text-[#2563EB]'
                                    : 'text-[#94A3B8]'
                                }`}
                              >
                                {d.slice(8)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Desktop 7-Day Cell Matrix Table (md+) */}
            <div className="hidden rounded-3xl border border-[#E2E8F5] bg-white p-6 md:block">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    최근 7일 셀별 일일 출석 매트릭스
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    셀 이름을 클릭하면 해당 셀 상세 현황으로, 날짜를 클릭하면 해당 일자 명단으로 이동합니다.
                  </p>
                </div>
                <span className="font-mono text-xs text-[#64748B] tabular-nums">
                  {recent7Dates[0]} ~ {recent7Dates[recent7Dates.length - 1]}
                </span>
              </div>

              {cellBreakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#64748B]">
                  연결된 구글 시트에 셀 데이터가 없습니다.
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[660px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F5] text-xs text-[#64748B]">
                        <th className="py-3 pr-4 font-bold">셀 이름</th>
                        {recent7Dates.map((d) => (
                          <th
                            key={d}
                            className="px-2 py-3 text-right font-semibold"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedDate(d)}
                              className={`font-mono tabular-nums hover:text-[#2563EB] cursor-pointer ${
                                d === selectedDate
                                  ? 'font-bold text-[#2563EB] underline underline-offset-4'
                                  : 'text-[#64748B]'
                              }`}
                            >
                              {formatShortDate(d)}
                            </button>
                          </th>
                        ))}
                        <th className="py-3 pl-4 text-right font-bold">
                          7일 평균
                        </th>
                        <th className="py-3 pl-4 text-right font-bold">
                          선택일 최초/최근
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F9]">
                      {cellBreakdown.map((row) => (
                        <tr
                          key={row.cellName}
                          className="transition-colors hover:bg-[#F5F8FF]"
                        >
                          <td className="py-3.5 pr-4">
                            <button
                              type="button"
                              onClick={() => setSelectedCellFilter(row.cellName)}
                              className="font-bold text-[#0F172A] hover:text-[#2563EB] hover:underline cursor-pointer"
                            >
                              {row.cellName}
                            </button>
                          </td>
                          {row.dailyCounts.map((count, idx) => {
                            const dateStr = recent7Dates[idx];
                            const isSel = dateStr === selectedDate;
                            return (
                              <td
                                key={dateStr}
                                className={`px-2 py-3.5 text-right font-mono text-sm tabular-nums ${
                                  isSel
                                    ? 'bg-[#EFF6FF] font-bold text-[#2563EB]'
                                    : count > 0
                                      ? 'text-[#0F172A]'
                                      : 'text-[#CBD5E1]'
                                }`}
                              >
                                {count}
                              </td>
                            );
                          })}
                          <td className="py-3.5 pl-4 text-right font-mono text-sm font-medium text-[#334155] tabular-nums">
                            {row.sevenDayAvg}명
                          </td>
                          <td className="py-3.5 pl-4 text-right font-mono text-xs text-[#64748B] tabular-nums">
                            {row.earliestTime} / {row.latestTime}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[#E2E8F5] bg-[#F5F8FF] font-bold text-[#0F172A]">
                        <td className="py-3.5 pr-4 text-xs">전체 합계</td>
                        {recent7Dates.map((d) => {
                          const sum = records.filter((r) => r.date === d).length;
                          return (
                            <td
                              key={d}
                              className={`px-2 py-3.5 text-right font-mono text-sm tabular-nums ${
                                d === selectedDate
                                  ? 'text-[#2563EB]'
                                  : 'text-[#0F172A]'
                              }`}
                            >
                              {sum}
                            </td>
                          );
                        })}
                        <td className="py-3.5 pl-4 text-right font-mono text-sm tabular-nums">
                          {(
                            recent7Dates.reduce(
                              (acc, d) =>
                                acc + records.filter((r) => r.date === d).length,
                              0
                            ) / 7
                          ).toFixed(1)}
                          명
                        </td>
                        <td className="py-3.5 pl-4 text-right font-mono text-xs text-[#94A3B8]">
                          -
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Selected Date Attendance Log */}
        <section className="mt-5 rounded-3xl border border-[#E2E8F5] bg-white p-5 sm:p-6 lg:mt-6">
          <div className="flex flex-col gap-3 border-b border-[#EEF2F9] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {selectedDate} 상세 출석 명단
                {activeCellScope ? ` · ${activeCellScope}` : ''}
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                총 {filteredTableRecords.length}건 · 구글 시트 원본 행 기준
              </p>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="이름 또는 셀 검색"
                className="min-h-[44px] w-full rounded-2xl border border-[#E2E8F5] bg-[#F8FAFF] pr-3.5 pl-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none sm:w-56 sm:text-xs"
              />
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 py-6">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-12 animate-pulse rounded-2xl bg-[#EEF3FC]"
                />
              ))}
            </div>
          ) : filteredTableRecords.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-[#334155]">
                선택한 날짜에 기록된 출석이 없습니다.
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                구글 시트에 기록이 추가되면 새로고침 시 바로 반영됩니다.
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#EEF2F9] md:hidden">
                {filteredTableRecords.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex min-h-[60px] items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-bold text-[#0F172A]">
                        {rec.name}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#64748B]">
                        {rec.cell}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs font-medium text-[#475569] tabular-nums">
                        {rec.time || rec.checkedAt}
                      </span>
                      {canWrite && (
                        <button
                          type="button"
                          disabled={deletingRow === rec.rowNumber}
                          onClick={() => handleDeleteRow(rec.rowNumber)}
                          aria-label={`${rec.name} 출석 기록 삭제`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#94A3B8] active:bg-red-50 active:text-red-600 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F5] text-xs text-[#64748B]">
                      <th className="py-3 pr-4 font-bold">셀 이름</th>
                      <th className="py-3 pr-4 font-bold">이름</th>
                      <th className="py-3 pr-4 font-bold">출석시간</th>
                      {canWrite && (
                        <th className="py-3 text-right font-bold">관리</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F9]">
                    {filteredTableRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        className="h-11 transition-colors hover:bg-[#F5F8FF]"
                      >
                        <td className="py-2.5 pr-4 font-medium text-[#475569]">
                          {rec.cell}
                        </td>
                        <td className="py-2.5 pr-4 font-bold text-[#0F172A]">
                          {rec.name}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-[#52607A] tabular-nums">
                          {rec.checkedAt}
                        </td>
                        {canWrite && (
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={deletingRow === rec.rowNumber}
                              onClick={() => handleDeleteRow(rec.rowNumber)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#94A3B8] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40 cursor-pointer"
                              aria-label={`${rec.name} 출석 기록 삭제`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {deletingRow === rec.rowNumber ? '삭제 중' : '삭제'}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (< lg) */}
      <nav
        aria-label="모바일 대시보드 탭"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#E2E8F5] bg-white/94 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid h-16 grid-cols-3 items-center">
          <button
            type="button"
            onClick={() => {
              setViewMode('overall');
              setShowSettings(false);
            }}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              viewMode === 'overall' && !showSettings
                ? 'text-[#2563EB]'
                : 'text-[#94A3B8]'
            }`}
          >
            <BarChart3
              className="h-5 w-5"
              strokeWidth={viewMode === 'overall' && !showSettings ? 2.3 : 1.8}
            />
            <span className="text-[11px] font-bold tracking-tight">
              전체 현황
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('by-cell');
              setShowSettings(false);
            }}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              viewMode === 'by-cell' && !showSettings
                ? 'text-[#2563EB]'
                : 'text-[#94A3B8]'
            }`}
          >
            <Users
              className="h-5 w-5"
              strokeWidth={viewMode === 'by-cell' && !showSettings ? 2.3 : 1.8}
            />
            <span className="text-[11px] font-bold tracking-tight">
              셀별 현황
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              showSettings ? 'text-[#2563EB]' : 'text-[#94A3B8]'
            }`}
          >
            <Settings
              className="h-5 w-5"
              strokeWidth={showSettings ? 2.3 : 1.8}
            />
            <span className="text-[11px] font-bold tracking-tight">
              시트 설정
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};
