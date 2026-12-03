'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGithub,
  faInstagram,
  faLinkedin,
  faXTwitter,
} from '@fortawesome/free-brands-svg-icons';

const BRAND_ICON_MAP = {
  github: faGithub,
  linkedin: faLinkedin,
  instagram: faInstagram,
  twitter: faXTwitter,
};

/**
 * Ikon media sosial khusus menggunakan Font Awesome sesuai standar arsitektur.
 */
export function SocialFooterIcons({ links = [] }) {
  if (!Array.isArray(links) || links.length === 0) return null;

  return (
    <div className="flex items-center gap-2.5">
      {links.map((item) => {
        const iconDef = BRAND_ICON_MAP[item.id] || faGithub;
        return (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.label}
            className="text-sidebar-muted hover:text-sidebar-text transition-colors text-xs"
          >
            <FontAwesomeIcon icon={iconDef} className="h-3.5 w-3.5" />
          </a>
        );
      })}
    </div>
  );
}
