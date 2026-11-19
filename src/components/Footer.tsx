import { SITE_NAME } from '../state/store';

export function Footer() {
  return (
    <footer id="contact" className="ftr">
      <div className="wrap">
        <div className="ftr-g">
          <div>
            <p style={{ font: '700 26px Fredoka, sans-serif', color: '#fff' }}>{SITE_NAME}</p>
            <p style={{ marginTop: 8, maxWidth: 300 }}>Wood-fired pizza, built your way and delivered hot.</p>
          </div>
          <div>
            <h4>Find us</h4>
            {/* TODO: real address and phone */}
            <p>[YOUR STREET ADDRESS]<br />[CITY, POSTCODE]<br /><a href="tel:+10000000000">[YOUR PHONE]</a></p>
          </div>
          <div>
            <h4>Opening hours</h4>
            <p>Mon–Thu · [HOURS]<br />Fri–Sat · [HOURS]<br />Sun · [HOURS]</p>
          </div>
          <div>
            <h4>Follow along</h4>
            <div className="soc">
              <a href="#contact" aria-label="Instagram">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
              </a>
              <a href="#contact" aria-label="Facebook">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h2z" /></svg>
              </a>
              <a href="#contact" aria-label="TikTok">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" /><path d="M14 3c.5 3 2.5 5 6 5" /></svg>
              </a>
            </div>
          </div>
        </div>
        <p className="copy">© 2026 {SITE_NAME}. All rights reserved.</p>
      </div>
    </footer>
  );
}
