import { create } from "zustand";
import type { GithubAuthStatus, GithubDeviceFlowInfo } from "@/lib/tauri";
import * as tauri from "@/lib/tauri";

/** State for tracking pending device flow authentication */
interface PendingDeviceFlow {
  containerId: string;
  environmentId: string;
  environmentName: string;
  info: GithubDeviceFlowInfo;
}

interface GitHubAuthState {
  /** Auth status keyed by containerId */
  authStatus: Map<string, GithubAuthStatus>;

  /** Currently pending device flow (only one at a time) */
  pendingDeviceFlow: PendingDeviceFlow | null;

  /** Whether the auth dialog is open */
  dialogOpen: boolean;

  /** Whether we're currently checking auth status */
  isCheckingAuth: Map<string, boolean>;

  /** Whether we're starting device flow */
  isStartingDeviceFlow: boolean;

  /** Whether we're waiting for auth completion */
  isWaitingForCompletion: boolean;

  /** Error message if something went wrong */
  error: string | null;

  // Actions
  checkAuthStatus: (containerId: string) => Promise<GithubAuthStatus>;
  startDeviceAuth: (containerId: string, environmentId: string, environmentName: string) => Promise<void>;
  completeDeviceAuth: () => Promise<boolean>;
  cancelDeviceAuth: () => void;
  openDialog: () => void;
  closeDialog: () => void;
  clearError: () => void;

  // Selectors
  getAuthStatus: (containerId: string) => GithubAuthStatus | undefined;
  isAuthenticated: (containerId: string) => boolean;
}

export const useGithubAuthStore = create<GitHubAuthState>((set, get) => ({
  authStatus: new Map(),
  pendingDeviceFlow: null,
  dialogOpen: false,
  isCheckingAuth: new Map(),
  isStartingDeviceFlow: false,
  isWaitingForCompletion: false,
  error: null,

  checkAuthStatus: async (containerId: string) => {
    // Mark as checking
    set((state) => ({
      isCheckingAuth: new Map(state.isCheckingAuth).set(containerId, true),
    }));

    try {
      const status = await tauri.checkGithubAuth(containerId);

      set((state) => {
        const newAuthStatus = new Map(state.authStatus);
        newAuthStatus.set(containerId, status);
        const newIsCheckingAuth = new Map(state.isCheckingAuth);
        newIsCheckingAuth.delete(containerId);
        return {
          authStatus: newAuthStatus,
          isCheckingAuth: newIsCheckingAuth,
        };
      });

      return status;
    } catch (err) {
      console.error("[GitHubAuthStore] Failed to check auth status:", err);
      set((state) => {
        const newIsCheckingAuth = new Map(state.isCheckingAuth);
        newIsCheckingAuth.delete(containerId);
        return {
          isCheckingAuth: newIsCheckingAuth,
          error: err instanceof Error ? err.message : String(err),
        };
      });

      return { authenticated: false, username: null };
    }
  },

  startDeviceAuth: async (containerId: string, environmentId: string, environmentName: string) => {
    set({
      isStartingDeviceFlow: true,
      error: null,
      dialogOpen: true,
    });

    try {
      const info = await tauri.startGithubDeviceAuth(containerId);

      set({
        pendingDeviceFlow: {
          containerId,
          environmentId,
          environmentName,
          info,
        },
        isStartingDeviceFlow: false,
      });
    } catch (err) {
      console.error("[GitHubAuthStore] Failed to start device auth:", err);
      set({
        isStartingDeviceFlow: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  completeDeviceAuth: async () => {
    const { pendingDeviceFlow } = get();
    if (!pendingDeviceFlow) {
      return false;
    }

    set({
      isWaitingForCompletion: true,
      error: null,
    });

    try {
      const success = await tauri.completeGithubDeviceAuth(pendingDeviceFlow.containerId);

      if (success) {
        // Update auth status
        const status = await tauri.checkGithubAuth(pendingDeviceFlow.containerId);
        set((state) => {
          const newAuthStatus = new Map(state.authStatus);
          newAuthStatus.set(pendingDeviceFlow.containerId, status);
          return {
            authStatus: newAuthStatus,
            isWaitingForCompletion: false,
            pendingDeviceFlow: null,
            dialogOpen: false,
          };
        });
      } else {
        set({
          isWaitingForCompletion: false,
          error: "Authentication timed out. Please try again.",
        });
      }

      return success;
    } catch (err) {
      console.error("[GitHubAuthStore] Failed to complete device auth:", err);
      set({
        isWaitingForCompletion: false,
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  },

  cancelDeviceAuth: () => {
    set({
      pendingDeviceFlow: null,
      dialogOpen: false,
      isStartingDeviceFlow: false,
      isWaitingForCompletion: false,
      error: null,
    });
  },

  openDialog: () => {
    set({ dialogOpen: true });
  },

  closeDialog: () => {
    set({
      dialogOpen: false,
      pendingDeviceFlow: null,
      isStartingDeviceFlow: false,
      isWaitingForCompletion: false,
      error: null,
    });
  },

  clearError: () => {
    set({ error: null });
  },

  getAuthStatus: (containerId: string) => {
    return get().authStatus.get(containerId);
  },

  isAuthenticated: (containerId: string) => {
    const status = get().authStatus.get(containerId);
    return status?.authenticated ?? false;
  },
}));
