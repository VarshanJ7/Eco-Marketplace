import { SettingsForm } from '@/components/settings-form';
import { requireMe } from '@/lib/server';

export const metadata = { title: 'Settings' };

export default async function Settings() {
  return <div className="page max-w-xl"><h1 className="mb-6">Settings</h1><SettingsForm me={await requireMe('/settings')} /></div>;
}
