import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ModeBanner } from '../common/ModeBanner';
import { Sidebar } from './Sidebar';
import { TopNav } from './TopNav';

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#070B14] text-slate-100">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav onOpenMobileMenu={() => setMobileOpen(true)} />
        <ModeBanner />
        <main className="sports-grid-bg flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
