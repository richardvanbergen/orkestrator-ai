import { useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, ExternalLink, CheckCircle2, XCircle, Copy, Check } from "lucide-react";
import { useGithubAuthStore } from "@/stores";
import * as tauri from "@/lib/tauri";
import { useState } from "react";

export function GitHubDeviceAuthDialog() {
  const {
    dialogOpen,
    pendingDeviceFlow,
    isStartingDeviceFlow,
    isWaitingForCompletion,
    error,
    closeDialog,
    completeDeviceAuth,
    clearError,
  } = useGithubAuthStore();

  const [copied, setCopied] = useState(false);

  // Start polling when we have a device code
  useEffect(() => {
    if (pendingDeviceFlow && !isWaitingForCompletion && !error) {
      // Start polling for completion
      completeDeviceAuth();
    }
  }, [pendingDeviceFlow, isWaitingForCompletion, error, completeDeviceAuth]);

  // Reset copied state when dialog closes
  useEffect(() => {
    if (!dialogOpen) {
      setCopied(false);
    }
  }, [dialogOpen]);

  const handleOpenBrowser = useCallback(() => {
    if (pendingDeviceFlow?.info.verificationUri) {
      tauri.openInBrowser(pendingDeviceFlow.info.verificationUri);
    }
  }, [pendingDeviceFlow]);

  const handleCopyCode = useCallback(async () => {
    if (pendingDeviceFlow?.info.userCode) {
      try {
        await navigator.clipboard.writeText(pendingDeviceFlow.info.userCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error("Failed to copy code:", err);
      }
    }
  }, [pendingDeviceFlow]);

  const handleRetry = useCallback(() => {
    clearError();
    if (pendingDeviceFlow) {
      completeDeviceAuth();
    }
  }, [clearError, pendingDeviceFlow, completeDeviceAuth]);

  return (
    <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <svg
              viewBox="0 0 16 16"
              className="h-5 w-5"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            Authenticate with GitHub
          </DialogTitle>
          <DialogDescription>
            {pendingDeviceFlow?.environmentName ?? "Container"}
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {/* Loading state - getting device code */}
          {isStartingDeviceFlow && (
            <div className="flex flex-col items-center gap-4 py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Starting authentication...</p>
            </div>
          )}

          {/* Device code display */}
          {pendingDeviceFlow && !error && (
            <div className="space-y-4">
              <div className="text-center space-y-2">
                <p className="text-sm text-muted-foreground">
                  Enter this code at GitHub:
                </p>
                <div className="flex items-center justify-center gap-2">
                  <code className="text-3xl font-mono font-bold tracking-wider bg-muted px-4 py-2 rounded-md">
                    {pendingDeviceFlow.info.userCode}
                  </code>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10"
                    onClick={handleCopyCode}
                    title="Copy code"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex justify-center">
                <Button onClick={handleOpenBrowser} variant="default" className="gap-2">
                  <ExternalLink className="h-4 w-4" />
                  Open github.com/login/device
                </Button>
              </div>

              {/* Waiting indicator */}
              {isWaitingForCompletion && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground pt-4">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Waiting for you to complete authentication in browser...
                </div>
              )}

              <p className="text-xs text-center text-muted-foreground pt-2">
                The code expires in 15 minutes. After authenticating in the browser,
                git operations will work without prompting for credentials.
              </p>
            </div>
          )}

          {/* Error state */}
          {error && (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-3 py-4">
                <XCircle className="h-12 w-12 text-destructive" />
                <div className="text-center">
                  <p className="font-medium text-destructive">Authentication Failed</p>
                  <p className="text-sm text-muted-foreground mt-1">{error}</p>
                </div>
              </div>
              <div className="flex justify-center gap-2">
                <Button variant="outline" onClick={closeDialog}>
                  Cancel
                </Button>
                <Button onClick={handleRetry}>
                  Try Again
                </Button>
              </div>
            </div>
          )}

          {/* Success state (brief, before dialog closes) */}
          {!pendingDeviceFlow && !isStartingDeviceFlow && !error && dialogOpen && (
            <div className="flex flex-col items-center gap-3 py-8">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
              <p className="font-medium text-green-500">Successfully authenticated!</p>
            </div>
          )}
        </div>

        <DialogFooter>
          {!error && (
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
