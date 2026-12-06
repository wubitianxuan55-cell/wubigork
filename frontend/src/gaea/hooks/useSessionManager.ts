// 会话管理 hook — 列表刷新 + CRUD + 侧边栏状态
import { useState, useCallback } from "react";
import type { ProjectGroup, SessionMeta } from "../lib/types";

function dedupeSessions(sessions: SessionMeta[]): SessionMeta[] {
  const seen = new Set<string>();
  return sessions.filter((session) => {
    if (seen.has(session.path)) return false;
    seen.add(session.path);
    return true;
  });
}

function dedupeProjectGroups(groups: ProjectGroup[]): ProjectGroup[] {
  return groups.map((group) => ({
    ...group,
    sessions: dedupeSessions(group.sessions),
    archived: dedupeSessions(group.archived),
  }));
}

export function useSessionManager(
  newSession: () => Promise<void>,
  listSessions: () => Promise<SessionMeta[]>,
  listProjectSessions: () => Promise<ProjectGroup[]>,
  resumeSession: (path: string) => Promise<void>,
  deleteSession: (path: string) => Promise<void>,
  renameSession: (path: string, title: string) => Promise<void>,
  onError?: (message: string) => void,
) {
  const [sidebarSessions, setSidebarSessions] = useState<SessionMeta[]>([]);
  const [sidebarQuery, setSidebarQuery] = useState("");
  const [newSessionDone, setNewSessionDone] = useState(false);
  const [projectGroups, setProjectGroups] = useState<ProjectGroup[]>([]);
  // 文学树首页（WenxueHome）用它区分「加载中」与「空」；办公树不读，但 hook 两树共用。
  const [projectGroupsLoaded, setProjectGroupsLoaded] = useState(false);

  const refreshProjectGroups = useCallback(async () => {
    try {
      const groups = await listProjectSessions();
      setProjectGroups(dedupeProjectGroups(groups));
      return groups;
    } finally {
      setProjectGroupsLoaded(true);
    }
  }, [listProjectSessions]);

  const errText = useCallback((e: unknown) => (e instanceof Error ? e.message : String(e)), []);

  const refreshSessions = useCallback(async () => {
    const sessions = dedupeSessions(await listSessions());
    // 不截断：没有翻页入口，而 App 侧用这张表找当前会话——此前截到前 10 条，
    // 当前会话排在第 11 位之后就找不到。命令面板要的 10 条由它自己 slice。
    setSidebarSessions(sessions);
    // 项目分组与平铺列表同源刷新，保证侧边栏「项目」视图与旧入口一致
    await refreshProjectGroups();
    return sessions;
  }, [listSessions, refreshProjectGroups]);

  const startNewSession = useCallback(async () => {
    await newSession();
    setSidebarQuery("");
    await refreshSessions();
    setNewSessionDone(true);
    setTimeout(() => setNewSessionDone(false), 2000);
  }, [newSession, refreshSessions]);

  const handleResumeSession = useCallback(
    async (path: string) => {
      try {
        await resumeSession(path);
        await refreshSessions();
      } catch (e) {
        onError?.(`恢复会话失败：${errText(e)}`);
      }
    },
    [resumeSession, refreshSessions, onError, errText],
  );

  const handleDeleteSession = useCallback(
    async (path: string) => {
      try {
        await deleteSession(path);
      } catch (e) {
        // 删除失败→重新拉取列表恢复正确状态
        await refreshSessions();
        onError?.(`删除会话失败：${errText(e)}`);
        return;
      }
      // 乐观更新，避免删除后列表闪烁
      setSidebarSessions((prev) => prev.filter((s) => s.path !== path));
      void refreshProjectGroups();
    },
    [deleteSession, refreshSessions, refreshProjectGroups, onError, errText],
  );

  const handleRenameSession = useCallback(
    async (path: string, title: string) => {
      try {
        await renameSession(path, title);
        await refreshSessions();
      } catch (e) {
        onError?.(`重命名会话失败：${errText(e)}`);
      }
    },
    [renameSession, refreshSessions, onError, errText],
  );

  return {
    sidebarSessions, sidebarQuery, setSidebarQuery,
    newSessionDone, refreshSessions, startNewSession,
    projectGroups, projectGroupsLoaded, refreshProjectGroups,
    handleResumeSession, handleDeleteSession, handleRenameSession,
  };
}
