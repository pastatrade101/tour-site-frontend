import { writable } from 'svelte/store';

type Toast = { id: string; message: string; type: 'error' | 'success' };
export const toasts = writable<Toast[]>([]);
export const dismissToast = (id: string) => toasts.update((items) => items.filter((item) => item.id !== id));
export const toast = (message: string, type: Toast['type'] = 'success') => {
  const id = crypto.randomUUID();
  toasts.update((items) => [{ id, message, type }, ...items].slice(0, 4));
  setTimeout(() => dismissToast(id), type === 'error' ? 7000 : 3500);
};
