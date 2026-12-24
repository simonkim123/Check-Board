import { useCallback, useEffect, useState } from 'react';
import { AttendanceRecord } from './types/attendance';
import { fetchSheetData } from './lib/sheetsApi';
import { CheckInPage } from './components/CheckInPage';
import { AdminDashboard } from './components/AdminDashboard';

function isAdminRoute(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('ad');
}

export default function App() {
  const [adminView, setAdminView] = useState<boolean>(() => isAdminRoute());
  const [configured, setConfigured] = useState<boolean>(false);
  const [canWrite, setCanWrite] = useState<boolean>(false);
  const [cells, setCells] = useState<string[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setAdminView(isAdminRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSheetData();
      setConfigured(data.configured);
      setCanWrite(data.canWrite);
      setCells(data.cells);
      setRecords(data.records);
    } catch (err: any) {
      setLoadError(
        err?.message || '구글 시트 데이터를 불러오는 중 오류가 발생했습니다.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  if (adminView) {
    return (
      <AdminDashboard
        configured={configured}
        canWrite={canWrite}
        loading={loading}
        loadError={loadError}
        cells={cells}
        records={records}
        onRefresh={refreshData}
      />
    );
  }

  return (
    <CheckInPage
      configured={configured}
      canWrite={canWrite}
      loading={loading}
      loadError={loadError}
      cells={cells}
      onCheckInComplete={refreshData}
    />
  );
}
