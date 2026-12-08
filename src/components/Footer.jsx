import { socials } from '../data/references.js';
import { socialIcons } from './Icons.jsx';
import WhatsNewLink from './WhatsNewLink.jsx';

// One row in the intro's 560px measure, on the grid's left edge: a hairline on top,
// "© year Trove · What's new" on the left and the social links on the right.
export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="footer container--wide">
      <div className="footer__inner">
        <div className="footer__row">
          <p className="footer__meta">
            © {year} Trove
            <span className="intro__dot" aria-hidden="true">·</span>
            <WhatsNewLink className="footer__new" />
          </p>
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
        </div>
      </div>
    </footer>
  );
}
