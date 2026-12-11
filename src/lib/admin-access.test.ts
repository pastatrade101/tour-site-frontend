import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { allows, type SessionUser } from './admin-session';
import { assigneeFilter, assigneeName, assigneeOptions, type TeamMember } from './assignees';
import { coverage, customSummary, keysAt, leastAccess, levelOf, levelsFor, mayChoose, withLevel, type PermissionModule } from './permission-levels';

const tours: PermissionModule = { key: 'tours', label: 'Tours', group: 'Tour Management', read: ['tours.view'], write: ['tours.create', 'tours.update', 'tours.delete'] };
const errors: PermissionModule = { key: 'error_logs', label: 'Error logs', group: 'SEO', read: ['error_logs.view'], write: [] };
const sync: PermissionModule = { key: 'sync', label: 'Sync', group: 'Other', read: [], write: ['sync.run'] };
const all = [...tours.read, ...tours.write];

describe('access levels', () => {
  it('reads the level from the keys a role holds', () => {
    assert.equal(levelOf(tours, new Set()), 'none');
    assert.equal(levelOf(tours, new Set(['tours.view'])), 'read');
    assert.equal(levelOf(tours, new Set(all)), 'write');
    assert.equal(levelOf(tours, new Set(['tours.view', 'tours.update'])), 'custom');
    assert.equal(levelOf(tours, new Set(['tours.update'])), 'custom');
    assert.equal(levelOf(errors, new Set(['error_logs.view'])), 'read');
    assert.equal(levelOf(sync, new Set(['sync.run'])), 'write');
  });

  it('sets a level without touching other areas', () => {
    const start = new Set(['blog.view', 'tours.update']);
    assert.deepEqual([...withLevel(tours, start, 'read')].sort(), ['blog.view', 'tours.view']);
    assert.deepEqual([...withLevel(tours, start, 'write')].sort(), ['blog.view', ...all].sort());
    assert.deepEqual([...withLevel(tours, start, 'none')], ['blog.view']);
  });

  it('offers only the levels an area has', () => {
    assert.deepEqual(levelsFor(tours), ['none', 'read', 'write']);
    assert.deepEqual(levelsFor(errors), ['none', 'read']);
    assert.deepEqual(levelsFor(sync), ['none', 'write']);
    assert.deepEqual(keysAt(tours, 'none'), []);
  });

  it('puts a hand-picked mix in the shorter words', () => {
    assert.equal(customSummary(tours, new Set(['tours.view', 'tours.create', 'tours.update'])), 'Everything but delete');
    assert.equal(customSummary(tours, new Set(['tours.view', 'tours.update'])), 'Only view, update');
  });

  it('counts how many areas a role reaches', () => {
    assert.deepEqual(coverage([tours, errors, sync], new Set(['tours.update', 'error_logs.view'])), { edit: 1, view: 1, none: 1 });
  });
});

describe('what an editor may choose', () => {
  const viewer = new Set(['tours.view']);

  it('gives only what they hold', () => {
    assert.equal(mayChoose(tours, new Set(), 'read', viewer), true);
    assert.equal(mayChoose(tours, new Set(), 'write', viewer), false);
  });

  it('does not offer to take away what they do not hold', () => {
    assert.equal(mayChoose(tours, new Set(all), 'none', viewer), false);
    assert.equal(mayChoose(tours, new Set(all), 'read', viewer), false);
    assert.equal(mayChoose(tours, new Set(all), 'write', viewer), true, 'leaving it as it is');
    assert.equal(mayChoose(tours, new Set(['tours.view']), 'none', viewer), true);
  });
});

describe('the role a new person starts on', () => {
  const admin = { key: 'admin', permissions: ['a', 'b', 'c'] };
  const rates = { key: 'rates_manager', permissions: ['a', 'b'] };

  it('is Viewer when it can be given, otherwise the one that can do least', () => {
    assert.equal(leastAccess([admin, rates, { key: 'viewer', permissions: ['a', 'b', 'c', 'd'] }]), 'viewer');
    assert.equal(leastAccess([admin, rates]), 'rates_manager');
    assert.equal(leastAccess([]), '');
  });
});

describe('what the signed-in person may open', () => {
  const person = (role: string, permissions?: string[]): SessionUser => ({ sub: '1', email: 'a@b.test', role, permissions });

  it('goes by their permissions', () => {
    assert.equal(allows(person('editor', ['blog.view']), 'blog.view'), true);
    assert.equal(allows(person('editor', ['blog.view']), 'roles.view'), false);
    assert.equal(allows(person('editor', []), 'blog.view'), false);
  });

  it('lets a super admin open everything, and anyone a page that needs nothing', () => {
    assert.equal(allows(person('super_admin', []), 'roles.view'), true);
    assert.equal(allows(person('viewer', [])), true);
  });

  it('hides everything until the session is known, and nothing from a server that does not say', () => {
    assert.equal(allows(null, 'tours.view'), false);
    assert.equal(allows(person('viewer'), 'tours.view'), true);
  });
});

describe('who work can be assigned to', () => {
  const team: TeamMember[] = [
    { id: '1', name: 'Asha', state: 'active' },
    { id: '2', name: 'Ben', state: 'off' },
    { id: '3', name: 'Cleo', state: 'removed' }
  ];
  const labels = (options: { label: string }[]) => options.map((o) => o.label);

  it('offers active people, and keeps whoever has it now', () => {
    assert.deepEqual(labels(assigneeOptions(team)), ['Unassigned', 'Asha']);
    assert.deepEqual(labels(assigneeOptions(team, '3')), ['Unassigned', 'Asha', 'Cleo (no longer active)']);
    assert.deepEqual(assigneeOptions([], '9'), [{ label: 'Unassigned', value: '' }, { label: 'Someone else', value: '9' }]);
  });

  it('filters by people who were switched off too, but not by everyone who ever left', () => {
    assert.deepEqual(labels(assigneeFilter(team)), ['All assignees', 'Asha', 'Ben (no longer active)']);
  });

  it('names whoever has it, also after they left', () => {
    assert.equal(assigneeName(team, '3'), 'Cleo');
    assert.equal(assigneeName(team, null), '');
    assert.equal(assigneeName([], '9'), 'Someone else');
  });
});
