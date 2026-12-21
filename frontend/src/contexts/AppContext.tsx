import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, DatasetItem } from '../lib/api';
import {
  getLanguageConfig,
  isSupportedLanguageCode,
  translateUI,
  type LanguageOption,
} from '../i18n/translations';
import { ttsService } from '../lib/ttsAdapter';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  preferredLanguage: string;
  organization: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  timestamp: string;
  read: boolean;
}

interface AppContextValue {
  user: AuthUser | null;
  authReady: boolean;
  datasets: DatasetItem[];
  activeDatasetId: string | null;
  activeDataset: DatasetItem | null;
  activeVersionId: string | null;
  language: string;
  languageConfig: LanguageOption;
  globalSearch: string;
  notifications: NotificationItem[];
  t: (key: string) => string;
  setActiveDatasetId: (id: string | null, versionId?: string | null) => void;
  setActiveVersionId: (versionId: string | null) => void;
  setLanguage: (code: string) => void;
  setGlobalSearch: (q: string) => void;
  refreshDatasets: () => Promise<DatasetItem[]>;
  pushNotification: (title: string, message: string, type?: NotificationItem['type']) => void;
  markNotificationsRead: () => void;
  setAuthSession: (token: string, user: AuthUser) => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [datasets, setDatasets] = useState<DatasetItem[]>([]);
  const [activeDatasetId, setActiveDatasetIdState] = useState<string | null>(
    () => localStorage.getItem('maya_active_dataset_id')
  );
  const [activeVersionId, setActiveVersionIdState] = useState<string | null>(null);
  const [language, setLanguageState] = useState<string>(() => {
    const saved = localStorage.getItem('maya_language');
    return saved && isSupportedLanguageCode(saved) ? getLanguageConfig(saved).code : 'en';
  });
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const pushNotification = useCallback(
    (title: string, message: string, type: NotificationItem['type'] = 'info') => {
      const item: NotificationItem = {
        id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        type,
        timestamp: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 25));
    },
    []
  );

  const markNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const refreshDatasets = useCallback(async (): Promise<DatasetItem[]> => {
    try {
      const res = await api.listDatasets();
      const list: DatasetItem[] = res.datasets || [];
      setDatasets(list);
      setActiveDatasetIdState((current) => {
        if (current && list.some((d) => d._id === current)) {
          return current;
        }
        const first = list[0]?._id || null;
        if (first) localStorage.setItem('maya_active_dataset_id', first);
        else localStorage.removeItem('maya_active_dataset_id');
        return first;
      });
      return list;
    } catch {
      return [];
    }
  }, []);

  // Initialize authenticated session cleanly
  useEffect(() => {
    let mounted = true;
    async function initAuth() {
      try {
        const existingToken = localStorage.getItem('maya_auth_token');
        if (existingToken) {
          try {
            const me = await api.getMe();
            if (mounted && me?.user) {
              setUser(me.user);
              setAuthReady(true);
              await refreshDatasets();
              return;
            }
          } catch {
            localStorage.removeItem('maya_auth_token');
          }
        }
        const session = await api.createDemoSession();
        if (mounted && session?.token) {
          localStorage.setItem('maya_auth_token', session.token);
          setUser(session.user);
          setAuthReady(true);
          await refreshDatasets();
        }
      } catch {
        if (mounted) setAuthReady(true);
      }
    }
    initAuth();
    return () => {
      mounted = false;
    };
  }, [refreshDatasets]);

  const setActiveDatasetId = useCallback((id: string | null, versionId: string | null = null) => {
    setActiveDatasetIdState(id);
    setActiveVersionIdState(versionId);
    if (id) localStorage.setItem('maya_active_dataset_id', id);
    else localStorage.removeItem('maya_active_dataset_id');
  }, []);

  const setActiveVersionId = useCallback((versionId: string | null) => {
    setActiveVersionIdState(versionId);
  }, []);

  useEffect(() => {
    const cfg = getLanguageConfig(language);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = cfg.locale;
    }
  }, [language]);

  const setLanguage = useCallback((code: string) => {
    const cfg = getLanguageConfig(code);
    // Stop any currently playing speech immediately when switching languages
    ttsService.stop();
    setLanguageState(cfg.code);
    localStorage.setItem('maya_language', cfg.code);
    api.updatePreferences({ preferredLanguage: cfg.code }).catch(() => {});
  }, []);

  const setAuthSession = useCallback(
    (token: string, nextUser: AuthUser) => {
      localStorage.setItem('maya_auth_token', token);
      setUser(nextUser);
      refreshDatasets();
    },
    [refreshDatasets]
  );

  const logout = useCallback(async () => {
    localStorage.removeItem('maya_auth_token');
    const session = await api.createDemoSession();
    localStorage.setItem('maya_auth_token', session.token);
    setUser(session.user);
    await refreshDatasets();
  }, [refreshDatasets]);

  const t = useCallback((key: string) => translateUI(language, key), [language]);
  const languageConfig = getLanguageConfig(language);

  const activeDataset = datasets.find((d) => d._id === activeDatasetId) || null;

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        datasets,
        activeDatasetId,
        activeDataset,
        activeVersionId,
        language,
        languageConfig,
        globalSearch,
        notifications,
        t,
        setActiveDatasetId,
        setActiveVersionId,
        setLanguage,
        setGlobalSearch,
        refreshDatasets,
        pushNotification,
        markNotificationsRead,
        setAuthSession,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
