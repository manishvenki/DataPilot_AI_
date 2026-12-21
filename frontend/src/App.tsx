import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from './contexts/AppContext';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { DataWorkspacePage } from './pages/DataWorkspacePage';
import { GenerateDataPage } from './pages/GenerateDataPage';
import { AskMayaPage } from './pages/AskMayaPage';
import { HistoryReportsPage } from './pages/HistoryReportsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/workspace" element={<DataWorkspacePage />} />
              <Route path="/generate" element={<GenerateDataPage />} />
              <Route path="/assistant" element={<AskMayaPage />} />
              <Route path="/history" element={<HistoryReportsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </QueryClientProvider>
  );
}

export default App;
