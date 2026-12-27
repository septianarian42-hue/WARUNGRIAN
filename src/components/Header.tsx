import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { UserProfile } from '../shared/types.ts';

export type AppView = 'home' | 'catalog' | 'orders' | 'profile' | 'admin';

interface HeaderProps {
  storeName: string;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
  user: UserProfile | null;
  authLoading: boolean;
  onSignIn: () => void;
}

export function Header({
  storeName,
  activeView,
  onNavigate,
  cartCount,
  onOpenCart,
  user,
  authLoading,
  onSignIn,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const allNavItems: Array<{ id: AppView; label: string; show: boolean }> = [
    { id: 'home', label: 'Beranda', show: true },
    { id: 'catalog', label: 'Katalog', show: true },
    { id: 'orders', label: 'Pesanan', show: true },
    { id: 'profile', label: 'Profil', show: Boolean(user) },
    { id: 'admin', label: 'Kelola Warung', show: user?.role === 'admin' },
  ];
  const navItems = allNavItems.filter((item) => item.show);

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E1E7E3] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-xl font-bold tracking-tight text-[#143D2F] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {storeName}
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5952]"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#184E3B] font-semibold'
                    : 'hover:text-[#184E3B]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#184E3B]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {activeView !== 'admin' ? (
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Buka keranjang belanja, ${cartCount} barang`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#184E3B] px-4 text-sm font-medium text-white transition-colors hover:bg-[#133E2F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Keranjang</span>
              <span className="font-mono text-xs tabular-nums">({cartCount})</span>
            </button>
          ) : !user && !authLoading ? (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex h-10 items-center rounded-lg bg-[#184E3B] px-4 text-sm font-medium text-white transition-colors hover:bg-[#133E2F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('catalog')}
              className="inline-flex h-10 items-center rounded-lg border border-[#D4DCD7] bg-white px-4 text-sm font-medium text-[#184E3B] transition-colors hover:bg-[#EFF6F3] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Toko
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E1E7E3] text-[#184E3B] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Menu navigasi seluler"
          className="border-t border-[#E1E7E3] bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EFF6F3] text-[#184E3B] font-semibold'
                      : 'text-[#37463F] hover:bg-[#F4F7F5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            {!user && !authLoading && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                className="mt-1 flex h-11 items-center rounded-lg px-3 text-left text-sm font-semibold text-[#184E3B] hover:bg-[#EFF6F3] cursor-pointer"
              >
                Masuk dengan Google
              </button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
