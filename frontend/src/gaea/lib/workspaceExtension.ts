// Gaea 原生右栏扩展入口（不是 DSH/Cordis 兼容层）。
//
// An in-tree extension receives only the sidebar registration surface and a
// composite disposer. It never receives the Wails bridge, pane store, or the
// complete application context; opening files/tabs remains the host's job.
import {
  registerFileViewer,
  registerWorkspaceTab,
  type WorkspaceFileViewerRegistration,
  type WorkspaceTabRegistration,
} from "./sidebarRegistry";

export interface WorkspaceExtensionHost {
  registerTab(descriptor: WorkspaceTabRegistration): () => void;
  registerFileViewer(descriptor: WorkspaceFileViewerRegistration): () => void;
}

export type WorkspaceExtensionInstaller = (
  host: WorkspaceExtensionHost,
) => void | (() => void);

/**
 * Install one in-tree extension. Every registration is owned by the returned
 * composite disposer, including registrations made before an installer throws.
 */
export function installWorkspaceExtension(
  installer: WorkspaceExtensionInstaller,
): () => void {
  const disposers: Array<() => void> = [];
  const disposeAll = (): void => {
    for (const dispose of disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch {
        // One broken extension must not prevent the rest of its registrations
        // from being released.
      }
    }
  };
  const host: WorkspaceExtensionHost = {
    registerTab: (descriptor) => {
      const dispose = registerWorkspaceTab(descriptor);
      disposers.push(dispose);
      return dispose;
    },
    registerFileViewer: (descriptor) => {
      const dispose = registerFileViewer(descriptor);
      disposers.push(dispose);
      return dispose;
    },
  };

  let teardown: void | (() => void);
  try {
    teardown = installer(host);
  } catch (error) {
    disposeAll();
    throw error;
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    try {
      teardown?.();
    } finally {
      disposeAll();
    }
  };
}
