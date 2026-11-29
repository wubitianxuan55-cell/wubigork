// gaea AgentNetwork -> upstream "agentTeam" / "subagentCatalog" projections.
// Upstream only needs membership (root as lead, children as teammates) to draw the
// fleet row; task boards are gaea-side and stay out of this projection.
interface NetNode {
  id: string
  name: string
  kind?: string
  status?: string
  children?: NetNode[]
}

interface TeamMember {
  id: string
  name: string
  role: 'lead' | 'teammate'
  phase: 'active' | 'failed'
}

function rootOf(net: unknown): NetNode | null {
  const root = (net as { root?: NetNode } | null)?.root
  return root && typeof root.id === 'string' ? root : null
}

export function toAgentTeam(net: unknown): { enabled: boolean; members: TeamMember[] } | null {
  const root = rootOf(net)
  if (root === null) return null
  const members: TeamMember[] = [{ id: root.id, name: root.name || 'lead', role: 'lead', phase: 'active' }]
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

export function toSubagentCatalog(net: unknown): { id: string; name: string; mode: 'continuable' }[] {
  const root = rootOf(net)
  if (root === null) return []
  const out: { id: string; name: string; mode: 'continuable' }[] = []
  const walk = (node: NetNode): void => {
    for (const child of node.children ?? []) {
      if (child.kind === 'fold') {
        walk(child)
        continue
      }
      out.push({ id: child.id, name: child.name, mode: 'continuable' })
      walk(child)
    }
  }
  walk(root)
  return out
}
