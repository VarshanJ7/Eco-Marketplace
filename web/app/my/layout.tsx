import { Tabs } from '@/components/tabs';

export default function MyLayout({ children }: { children: React.ReactNode }) {
  return <div className="page"><Tabs />{children}</div>;
}
