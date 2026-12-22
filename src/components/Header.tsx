import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';

interface HeaderProps {
  cartCount: number;
  wishlistCount: number;
  isSignedIn: boolean;
  isAdmin: boolean;
  onOpenCart: (initialTab?: 'bag' | 'wishlist') => void;
  onOpenAccount: () => void;
  onOpenTryOn: () => void;
  onOpenAdmin: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export function Header({
  cartCount,
  wishlistCount,
  isSignedIn,
  isAdmin,
  onOpenCart,
  onOpenAccount,
  onOpenTryOn,
  onOpenAdmin,
  onNavigateSection,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Collections', action: () => onNavigateSection('collections') },
    { label: 'Catalogue', action: () => onNavigateSection('catalogue') },
    { label: 'Rates', action: () => onNavigateSection('rates') },
    { label: 'Try-On', action: onOpenTryOn },
    { label: isSignedIn ? 'Account' : 'Sign In', action: onOpenAccount },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#26211A] bg-[#0C0B09]/95 text-[#F8F5EE] backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
        {/* Zone 1: Single wordmark element */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setMobileMenuOpen(false);
          }}
          className="font-display text-2xl font-semibold tracking-[0.06em] text-[#E2C78B] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C5A059]"
        >
          KrushnaHeera
        </a>

        {/* Zone 2: 5 clean single-line text links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className="text-sm font-medium tracking-[0.02em] text-[#DCD5C7] transition-colors duration-150 hover:text-[#E2C78B] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C5A059]"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenCart('bag')}
            aria-label={`Open shopping bag (${cartCount} items)`}
            className="inline-flex min-h-[40px] items-center gap-2 border border-[#C5A059]/70 px-4 py-2 text-xs font-semibold tracking-[0.04em] text-[#F8F5EE] transition-colors duration-150 hover:bg-[#C5A059] hover:text-[#0C0B09] whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center text-[#E2C78B] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#26211A] bg-[#12100C] px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  item.action();
                }}
                className="min-h-[44px] border-b border-[#221E17] py-2 text-left text-sm font-medium text-[#EFEAE0] hover:text-[#E2C78B]"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateSection('contact');
              }}
              className="min-h-[44px] border-b border-[#221E17] py-2 text-left text-sm font-medium text-[#EFEAE0] hover:text-[#E2C78B]"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenCart('wishlist');
              }}
              className="min-h-[44px] py-2 text-left text-sm font-medium text-[#C5A059]"
            >
              Saved Wishlist ({wishlistCount})
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAdmin();
                }}
                className="min-h-[44px] py-2 text-left text-sm font-semibold text-[#E2C78B]"
              >
                Admin Dashboard
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
