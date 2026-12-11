/**
 * Roles are stored as permission keys (tours.view, tours.update …). The roles
 * page shows them per area as No access / View / Edit, with the single actions
 * one click away for anything finer.
 */
export type PermissionModule = { key: string; label: string; group: string; read: string[]; write: string[] };
export type Level = 'none' | 'read' | 'write' | 'custom';
/** What can be chosen. "custom" is only ever the result of picking single actions. */
export type ChosenLevel = Exclude<Level, 'custom'>;

export const LEVEL_LABEL: Record<ChosenLevel, string> = { none: 'None', read: 'View', write: 'Edit' };

export const keysOf = (module: PermissionModule): string[] => [...module.read, ...module.write];

export const levelOf = (module: PermissionModule, granted: ReadonlySet<string>): Level => {
  const held = keysOf(module).filter((key) => granted.has(key));
  if (!held.length) return 'none';
  if (held.length === keysOf(module).length) return module.write.length ? 'write' : 'read';
  return module.read.length && held.length === module.read.length && module.read.every((key) => granted.has(key)) ? 'read' : 'custom';
};

/** The levels an area offers: no View with nothing to view, no Edit with nothing to change. */
export const levelsFor = (module: PermissionModule): ChosenLevel[] => [
  'none',
  ...(module.read.length ? (['read'] as const) : []),
  ...(module.write.length ? (['write'] as const) : [])
];

/** The keys a level stands for. */
export const keysAt = (module: PermissionModule, level: ChosenLevel): string[] =>
  level === 'none' ? [] : level === 'read' ? module.read : keysOf(module);

export const withLevel = (module: PermissionModule, granted: ReadonlySet<string>, level: ChosenLevel): Set<string> => {
  const next = new Set(granted);
  for (const key of keysOf(module)) next.delete(key);
  for (const key of keysAt(module, level)) next.add(key);
  return next;
};

/**
 * Whether someone holding `mine` may put an area on `level`. They can add only
 * what they hold, and cannot take away what they do not: the API keeps those
 * keys, so offering it here would show a change that never happens.
 */
export const mayChoose = (module: PermissionModule, granted: ReadonlySet<string>, level: ChosenLevel, mine: ReadonlySet<string>): boolean => {
  const next = withLevel(module, granted, level);
  return keysOf(module).every((key) => granted.has(key) === next.has(key) || mine.has(key));
};

/** "create" from tours.create, "publish" from tours.publish. */
export const actionLabel = (key: string) => (key.split('.')[1] ?? key).replace(/_/g, ' ');

/** A hand-picked mix in words, whichever way is shorter: "Everything but delete", or "Only view, update". */
export const customSummary = (module: PermissionModule, granted: ReadonlySet<string>) => {
  const held = keysOf(module).filter((key) => granted.has(key));
  const missing = keysOf(module).filter((key) => !granted.has(key));
  return missing.length < held.length ? `Everything but ${missing.map(actionLabel).join(', ')}` : `Only ${held.map(actionLabel).join(', ')}`;
};

export const groupModules = (modules: PermissionModule[]) => {
  const groups = new Map<string, PermissionModule[]>();
  for (const module of modules) groups.set(module.group, [...(groups.get(module.group) ?? []), module]);
  return [...groups.entries()].map(([label, items]) => ({ label, modules: items }));
};

/** How much of the CMS a role reaches, counted in areas. */
export const coverage = (modules: PermissionModule[], granted: ReadonlySet<string>) => {
  const levels = modules.map((module) => levelOf(module, granted));
  const view = levels.filter((level) => level === 'read').length;
  const none = levels.filter((level) => level === 'none').length;
  return { edit: modules.length - view - none, view, none };
};

/** The role to start a new person on: Viewer, or when it cannot be given, the one that can do least. */
export const leastAccess = (roles: ReadonlyArray<{ key: string; permissions: readonly string[] }>): string => {
  if (roles.some((role) => role.key === 'viewer')) return 'viewer';
  return [...roles].sort((a, b) => a.permissions.length - b.permissions.length)[0]?.key ?? '';
};
