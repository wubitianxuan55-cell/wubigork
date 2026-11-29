// gaea AgentNetwork -> the DSH sessions snapshot shape the fleet model reads.
// Snapshot: { byId: { [id]: { title, parentId?, origin:'subagent', running, updatedAt,
// projectionValues: { agentTeam, subagentCatalog } } } }.
import type { AgentNetwork } from '../../lib/types'

interface NetNode {
  id: string
  name: string
  kind?: string
  status?: string
  task?: string
  updatedAt?: number
  children?: NetNode[]
}

interface SnapshotRow {
  title: string
  parentId?: string
  origin?: 'subagent'
  running: boolean
  updatedAt: number
  projectionValues: { agentTeam: unknown; subagentCatalog: unknown }
}

export interface FleetSessionsFace {
  list: { getSnapshot(): unknown; subscribe(listener: () => void): () => void }
  refreshSubagents(id: string): Promise<void>
  scope?(id: string): unknown
}

function teamOf(net: AgentNetwork): { enabled: boolean; members: unknown[] } | null {
  const root = (net as { root?: NetNode }).root
  if (root === undefined) return null
  const members: unknown[] = [{ id: root.id, name: root.name || 'lead', role: 'lead', phase: 'active' }]
  const walk = (node: NetNode): void => {
    for (const child of node.children ?? []) {
      if (child.kind === 'fold') {
        walk(child)
        continue
      }
      members.push({
        id: child.id,
        name: child.name,
        role: 'teammate',
        phase: child.status === 'failed' || child.status === 'error' ? 'failed' : 'active',
      })
      walk(child)
    }
  }
  walk(root)
  return { enabled: members.length > 1, members }
}

export function buildFleetSnapshot(net: AgentNetwork | null, rootIdOverride?: string): unknown {
  if (net === null) return { byId: {} }
  const root = (net as { root?: NetNode }).root
  if (root === undefined) return { byId: {} }
  // The fleet model roots the forest at the current session id; gaea's network root
  // id ("root") is a display id, so the root row is re-keyed to the session path.
  const rootKey = rootIdOverride !== undefined && rootIdOverride !== '' ? rootIdOverride : root.id
  const byId: Record<string, SnapshotRow> = {}
  const team = teamOf(net)
  const catalog: { id: string; name: string; mode: 'continuable' }[] = []
  const walk = (node: NetNode, parentId: string | undefined): void => {
    for (const child of node.children ?? []) {
      if (child.kind === 'fold') {
        walk(child, parentId)
        continue
      }
      catalog.push({ id: child.id, name: child.name, mode: 'continuable' })
      byId[child.id] = {
        title: child.name,
        parentId: node.id === root.id ? rootKey : node.id,
        origin: 'subagent',
        running: child.status === 'running',
        updatedAt: (child.updatedAt ?? 0) * 1000,
        projectionValues: { agentTeam: team, subagentCatalog: catalog },
      }
      walk(child, child.id)
    }
  }
  byId[rootKey] = {
    title: root.name,
    running: root.status === 'running',
    updatedAt: (root.updatedAt ?? 0) * 1000,
    projectionValues: { agentTeam: team, subagentCatalog: catalog },
  }
  walk(root, rootKey)
  return { byId }
}

/** A DSH-compatible sessions face: stable snapshot per network, no polling. */
export function makeFleetFace(net: AgentNetwork | null, rootIdOverride?: string): FleetSessionsFace {
  const snapshot = buildFleetSnapshot(net, rootIdOverride)
  const listeners = new Set<() => void>()
  return {
    list: {
      getSnapshot: () => snapshot,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    refreshSubagents: async () => {},
    scope: () => undefined,
  }
}
