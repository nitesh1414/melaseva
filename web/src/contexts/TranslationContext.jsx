import { createContext, useContext, useEffect, useState } from 'react';
import { useGoogleTranslate } from '../hooks/useGoogleTranslate';

const TranslationContext = createContext();

// Common UI labels that need translation
export const UI_LABELS = {
  // Navigation
  dashboard: 'Dashboard',
  controlRoom: 'Control Room',
  complaints: 'Complaints',
  assets: 'Assets',
  assetsMap: 'Asset Map',
  facilities: 'Facilities',
  users: 'Users',
  departments: 'Departments',
  events: 'Events',
  masters: 'Master Data',
  qrCodes: 'QR Codes',
  reports: 'Reports',
  
  // Common actions
  add: 'Add',
  edit: 'Edit',
  delete: 'Delete',
  save: 'Save',
  cancel: 'Cancel',
  submit: 'Submit',
  search: 'Search',
  filter: 'Filter',
  export: 'Export',
  import: 'Import',
  refresh: 'Refresh',
  
  // Status
  active: 'Active',
  inactive: 'Inactive',
  pending: 'Pending',
  completed: 'Completed',
  cancelled: 'Cancelled',
  
  // Messages
  loading: 'Loading...',
  noData: 'No data found',
  confirm: 'Are you sure?',
  success: 'Success',
  error: 'Error',
  
  // Login
  login: 'Login',
  logout: 'Logout',
  username: 'Username',
  password: 'Password',
  
  // Forms
  name: 'Name',
  email: 'Email',
  phone: 'Phone',
  address: 'Address',
  description: 'Description',
  required: 'Required',
  optional: 'Optional',
};

export function TranslationProvider({ children }) {
  const { currentLanguage, changeLanguage, translateLabels, isLoading } = useGoogleTranslate();
  const [translatedLabels, setTranslatedLabels] = useState(UI_LABELS);

  useEffect(() => {
    const loadTranslations = async () => {
      if (currentLanguage === 'en') {
        setTranslatedLabels(UI_LABELS);
        return;
      }

      const translated = await translateLabels(UI_LABELS, currentLanguage);
      setTranslatedLabels(translated);
    };

    loadTranslations();
  }, [currentLanguage]);

  const t = (key) => {
    return translatedLabels[key] || UI_LABELS[key] || key;
  };

  return (
    <TranslationContext.Provider
      value={{
        currentLanguage,
        changeLanguage,
        translatedLabels,
        t,
        isLoading,
      }}
    >
      {children}
    </TranslationContext.Provider>
  );
}

export const useTranslation = () => {
  const context = useContext(TranslationContext);
  if (!context) {
    throw new Error('useTranslation must be used within TranslationProvider');
  }
  return context;
};

export default TranslationProvider;
