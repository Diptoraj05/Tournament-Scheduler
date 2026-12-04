import { NavLink } from 'react-router-dom';
import { Activity, X } from 'lucide-react';
import { NAV_ITEMS, NAV_SECTIONS } from './navigation';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col border-r border-[#1E293B] bg-[#080D18]">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-[#1E293B] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#00D4FF]/40 bg-gradient-to-br from-[#00D4FF]/20 to-[#2563EB]/20 shadow-[0_0_20px_rgba(0,212,255,0.18)]">
            <Activity className="h-5 w-5 text-[#00D4FF]" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">
              Smart<span className="text-[#00D4FF]">Sports</span>
            </div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
              Tournament Engine
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_SECTIONS.map((section) => {
          const items = NAV_ITEMS.filter((item) => item.section === section.key);
          return (
            <div key={section.key}>
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {section.title}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.id}
                      to={item.path}
                      end
                      onClick={onCloseMobile}
                      className={({ isActive }) =>
                        `group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                          isActive
                            ? 'border border-[#00D4FF]/30 bg-[#00D4FF]/10 text-[#00D4FF] shadow-[inset_2px_0_0_#00D4FF]'
                            : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white'
                        }`
                      }
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.status === 'placeholder' && (
                        <span className="ml-2 shrink-0 rounded border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 text-[9px] font-mono text-slate-400">
                          {item.targetPhase.replace('Phase ', 'P')}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer branch badge */}
      <div className="border-t border-[#1E293B] p-3">
        <div className="rounded-lg border border-[#1E293B] bg-[#0B1220] p-2.5 text-[11px]">
          <div className="flex items-center justify-between font-mono text-slate-400">
            <span>Engine Parity</span>
            <span className="text-[#00D4FF]">main + p8</span>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
            Aligned with C++ <code className="text-slate-400">TournamentEngine</code> &amp; Python{' '}
            <code className="text-slate-400">cli.py</code>.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}
