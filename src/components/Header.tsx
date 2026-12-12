import { AccountButton } from './account/Account';
import { calculateTotals } from '../lib/pricing';
import { fmt } from '../lib/svg';
import { SITE_NAME } from '../state/store';
import { usePizzaBuilder } from '../state/usePizzaBuilder';
import { Logo } from './art';

const LINKS = [
  ['#build', 'Build Your Pizza'],
  ['#how', 'How It Works'],
  ['#favorites', 'Menu Favorites'],
  ['#contact', 'Contact'],
] as const;

export function Header() {
  const { s, store } = usePizzaBuilder();
  const price = fmt(calculateTotals(s.pizza, 'delivery').total);
  const close = () => store.setState({ menuOpen: false });
  return (
    <header className="hdr">
      <div className="wrap hdr-in">
        <a href="#top" className="logo" aria-label={`${SITE_NAME}, back to top`}>
          <Logo />
          <span>{SITE_NAME}</span>
        </a>
        <nav id="py-nav" className={'nav' + (s.menuOpen ? ' open' : '')} aria-label="Main">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} onClick={close}>{label}</a>
          ))}
        </nav>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AccountButton className="btn btn-soft btn-sm hdr-acc" />
          <a href="#build" className={'pill' + (s.bumped ? (s.bump ? ' bump-a' : ' bump-b') : '')} aria-label={`Current pizza total ${price}, go to builder`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="9" cy="20" r="1.5" />
              <circle cx="18" cy="20" r="1.5" />
              <path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L22 7H6" />
            </svg>
            <span>{price}</span>
          </a>
          <button className="burger" type="button" aria-label="Open menu" aria-controls="py-nav" aria-expanded={s.menuOpen} onClick={() => store.setState({ menuOpen: !s.menuOpen })}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
