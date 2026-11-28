import { ExternalLink, ShieldAlert } from 'lucide-react';
import type { PageRoute } from './Navbar';

interface FooterProps {
  onNavigate: (page: PageRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-white/[0.08] bg-[#08090C]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6 space-y-3">
            <p className="font-display text-lg font-bold tracking-wide text-zinc-100">
              PUBG Mobile Account Recovery
            </p>
            <p className="max-w-lg text-sm leading-relaxed text-zinc-400">
              This is an independent player assistance platform and is not affiliated with, endorsed by, or part of KRAFTON, Level Infinite, Tencent Games, or official PUBG Mobile Customer Service. Account restoration decisions rest solely with official support, and recovery cannot be guaranteed.
            </p>
            <div className="flex items-start gap-2.5 pt-1 text-xs leading-relaxed text-amber-300/90">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Security rule: Never share PUBG passwords, social media passwords, OTP codes, or verification codes with any third party.
              </span>
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-200">Platform Navigation</h3>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="transition-colors hover:text-amber-400"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('recover')}
                  className="transition-colors hover:text-amber-400"
                >
                  Account Recovery Form
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('status')}
                  className="transition-colors hover:text-amber-400"
                >
                  Check Recovery Status
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="transition-colors hover:text-amber-400"
                >
                  Support Center & FAQ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="transition-colors hover:text-amber-400"
                >
                  Admin Console
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-200">Official Restoration Channels</h3>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <a
                  href="https://pubgmobile.helpshift.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-amber-400"
                >
                  <span>PUBG Mobile Official Help</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://support.pubg.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-amber-400"
                >
                  <span>KRAFTON Support Portal</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
            </ul>
            <p className="text-xs leading-relaxed text-zinc-500">
              In-game restoration: Open PUBG Mobile login screen, tap Help in the upper-right corner, and choose Account Recovery.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-white/[0.06] pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <p>Independent PUBG Mobile Player Assistance Platform · Zero-Credential Intake Standard</p>
          <p>Always complete final account restoration through official KRAFTON support.</p>
        </div>
      </div>
    </footer>
  );
}
