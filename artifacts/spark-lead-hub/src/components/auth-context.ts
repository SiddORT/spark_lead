import { createContext, useContext } from "react";

// Keep context identity stable when Fast Refresh replaces provider components.
export type PermissionMap = Record<string, Record<string, boolean>>;

interface AuthContextType {
  user: any;
  token: string | null;
  setToken: (token: string | null) => void;
  loading: boolean;
  role?: string;
  permissions?: PermissionMap;
  hasPermission: (resource: string, action: string) => boolean;
  refreshPermissions: () => void;
  isWhitelisted?: boolean;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
