import { SHOW_SOCIALS, socials } from '../data/references.js';
import { socialIcons } from './Icons.jsx';
import WhatsNewLink from './WhatsNewLink.jsx';
import PerPage from './PerPage.jsx';

// The footer (Figma "Footer/Desktop"): a hairline across the grid, "© year Trove ·
// What's new" on the left and the social links on the right. The social links are
// hidden until SHOW_SOCIALS is true (src/data/references.js); the row keeps its place.
export default function Footer({ className = '', perPage = false }) {
  const year = new Date().getFullYear();
  return (
    <footer className={`footer container--wide${className ? ` ${className}` : ''}`}>
      <div className="footer__inner">
        <div className="footer__row">
          <p className="footer__meta">
            © {year} Trove
            <span className="intro__dot" aria-hidden="true">·</span>
            <WhatsNewLink className="footer__new" />
          </p>
          {perPage && <PerPage className="footer__per" />}
          {SHOW_SOCIALS && socials.length > 0 && (
            <div className="socials">
              {socials.map((s) => {
                const Icon = socialIcons[s.id] || socialIcons.website;
                return (
                  <a key={s.id} className="icon-button icon-button--lg icon-button--touch" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label} title={s.label}>
                    <Icon width={18} height={18} />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
