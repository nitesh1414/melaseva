import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { TranslationProvider } from './contexts/TranslationContext';
import { BrandingProvider } from './contexts/BrandingContext';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
import './index.css';
import './i18n/i18n';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30000,       // Data considered fresh for 30s — no duplicate refetches
      gcTime: 5 * 60 * 1000,  // Keep unused cache for 5 min
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <BrandingProvider>
          <AccessibilityProvider>
          <TranslationProvider>
            <App />
          </TranslationProvider>
          </AccessibilityProvider>
        </BrandingProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
