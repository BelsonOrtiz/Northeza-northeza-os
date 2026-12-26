import { id, label, requireThat } from '../../core/src/index.ts';
export type Role = 'owner' | 'editor' | 'viewer';
export type Space = Readonly<{ id: string; name: string; ownerId: string }>;
export class Spaces {
  #spaces = new Map<string, Space>();
  #members = new Map<string, Map<string, Role>>();
  create(actor: string, name: string): Space {
    actor = label(actor);
    const space = Object.freeze({ id: id(), name: label(name), ownerId: actor });
    this.#spaces.set(space.id, space);
    this.#members.set(space.id, new Map([[actor, 'owner']]));
    return space;
  }
  require(actor: string, spaceId: string, capability: 'read' | 'write' | 'admin'): Space {
    const space = this.#spaces.get(spaceId);
    const role = this.#members.get(spaceId)?.get(actor);
    requireThat(space && role, 'FORBIDDEN', 'Space access denied');
    requireThat(capability === 'read' || role === 'owner' || (capability === 'write' && role === 'editor'), 'FORBIDDEN', 'Insufficient role');
    return space;
  }
  grant(actor: string, spaceId: string, member: string, role: 'editor' | 'viewer'): void {
    const space = this.require(actor, spaceId, 'admin');
    member = label(member);
    requireThat(member !== space.ownerId && (role === 'editor' || role === 'viewer'), 'INVALID', 'Invalid membership');
    this.#members.get(spaceId)!.set(member, role);
  }
  revoke(actor: string, spaceId: string, member: string): void {
    const space = this.require(actor, spaceId, 'admin');
    requireThat(member !== space.ownerId, 'INVALID', 'Cannot revoke owner');
    this.#members.get(spaceId)!.delete(member);
  }
  list(actor: string): Space[] {
    return [...this.#spaces.values()].filter(s => this.#members.get(s.id)?.has(actor));
  }
}
