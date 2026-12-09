import React, { createContext, useContext, useEffect } from 'react';

interface ThemeContextType {
  isDiwaliMode: boolean;
  toggleDiwaliMode: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.remove('diwali-theme');
    localStorage.removeItem('diwali-mode');
  }, []);

  const toggleDiwaliMode = () => {
    // Apple Spatial Glass is the permanent unified theme
  };

  return (
    <ThemeContext.Provider value={{ isDiwaliMode: false, toggleDiwaliMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
