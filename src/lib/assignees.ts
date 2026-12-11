/** Someone work can be assigned to, by name only. `off` is switched off, `removed` has left. */
export type TeamMember = { id: string; name: string; state: 'active' | 'off' | 'removed' };

type Option = { label: string; value: string };

const option = (person: TeamMember): Option => ({
  label: person.state === 'active' ? person.name : `${person.name} (no longer active)`,
  value: person.id
});

/** Who it can be given to: everyone active, and whoever has it now, so the list never shows an assigned item as blank. */
export const assigneeOptions = (team: TeamMember[], current?: string | null): Option[] => {
  const options = team.filter((person) => person.state === 'active' || person.id === current).map(option);
  if (current && !team.some((person) => person.id === current)) options.push({ label: 'Someone else', value: current });
  return [{ label: 'Unassigned', value: '' }, ...options];
};

/** Who a list can be filtered by: people who were switched off too, to find what they left behind. */
export const assigneeFilter = (team: TeamMember[]): Option[] => [
  { label: 'All assignees', value: 'all' },
  ...team.filter((person) => person.state === 'active').map(option),
  ...team.filter((person) => person.state === 'off').map(option)
];

export const assigneeName = (team: TeamMember[], id?: unknown): string => {
  if (!id) return '';
  return team.find((person) => person.id === String(id))?.name ?? 'Someone else';
};
