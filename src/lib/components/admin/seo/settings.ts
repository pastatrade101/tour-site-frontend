import { api } from '$lib/api/client';
import type { SeoSettings } from '$lib/seoTypes';

export const newId = () => Math.random().toString(36).slice(2, 12);
export const readSettings = async () => (await api.seo.settings()).data;

/**
 * Saves only the named parts. The rest is read again first, so two screens
 * (or two people) never overwrite each other's settings with old values.
 */
export const saveParts = async (parts: Partial<SeoSettings>) => {
  const { settings } = await readSettings();
  return (await api.seo.saveSettings({ ...settings, ...parts })).data;
};
export const saveModules = async (modules: Partial<SeoSettings['modules']>) => {
  const { settings } = await readSettings();
  return (await api.seo.saveSettings({ ...settings, modules: { ...settings.modules, ...modules } })).data;
};
