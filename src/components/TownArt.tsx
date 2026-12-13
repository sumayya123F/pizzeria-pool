// Slice Street as a little round town of different shops (café, pizza, bakery, market) with the car on
// the ring road: the game's picture now that it's about more than pizza. Same drawing as the app icon.

/** The title screen picture: the whole round town, the car bobbing along the ring road. */
export function TitleTown({ className }: { className?: string }) {
  return (
    <svg viewBox="80 170 864 800" className={className} aria-hidden="true">
      <defs><radialGradient id="tt-grass" cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="#A6E57A"/><stop offset="1" stopColor="#5DBB4E"/></radialGradient></defs>

  <ellipse cx="512" cy="600" rx="420" ry="360" fill="#3F9A45"/>
  <ellipse cx="512" cy="584" rx="410" ry="350" fill="url(#tt-grass)"/>
  {/* curvy ring road */}
  <path d="M170 600c0-150 140-250 342-250s342 100 342 250-140 270-342 270S170 750 170 600z" fill="none" stroke="#5A607A" strokeWidth="70"/>
  <path d="M170 600c0-150 140-250 342-250s342 100 342 250-140 270-342 270S170 750 170 600z" fill="none" stroke="#FFE15C" strokeWidth="10" strokeDasharray="36 32" strokeLinecap="round"/>

  {/* café: tall purple, back left */}
  <g>
    <rect x="318" y="300" width="150" height="300" rx="44" fill="#A98BFF"/>
    <path d="M318 352a75 70 0 0 1 150 0z" fill="#6F52D9"/>
    <g fill="#FFF6D6"><rect x="346" y="370" width="34" height="40" rx="17"/><rect x="406" y="370" width="34" height="40" rx="17"/><rect x="406" y="430" width="34" height="40" rx="17"/></g>
    {/* coffee cup sign */}
    <circle cx="393" cy="240" r="56" fill="#fff" stroke="#6F52D9" strokeWidth="10"/>
    <path d="M362 222h52v26c0 16-12 28-26 28s-26-12-26-28z" fill="#7A4A2E"/>
    <path d="M414 230c16 0 18 22 0 22" fill="none" stroke="#7A4A2E" strokeWidth="7" strokeLinecap="round"/>
    <path d="M378 212c-6-8 6-14 0-22M396 212c-6-8 6-14 0-22" fill="none" stroke="#B9A6FF" strokeWidth="6" strokeLinecap="round"/>
  </g>
  {/* pizza shop: orange, back right */}
  <g>
    <rect x="556" y="340" width="150" height="260" rx="40" fill="#FFA24A"/>
    <path d="M556 388a75 66 0 0 1 150 0z" fill="#E0662F"/>
    <g fill="#FFF6D6"><rect x="584" y="430" width="34" height="46" rx="17"/><rect x="644" y="430" width="34" height="46" rx="17"/></g>
    {/* slice sign */}
    <circle cx="631" cy="282" r="56" fill="#fff" stroke="#E0662F" strokeWidth="10"/>
    <path d="M600 258h62l-31 58z" fill="#FFC94A" stroke="#D98A2E" strokeWidth="6" strokeLinejoin="round"/>
    <circle cx="620" cy="272" r="7" fill="#D9452F"/><circle cx="640" cy="282" r="6" fill="#D9452F"/>
  </g>
  {/* bakery: pink, front left */}
  <g>
    <rect x="250" y="520" width="170" height="170" rx="36" fill="#FF8FB1"/>
    <path d="M238 540a97 70 0 0 1 194 0z" fill="#E0507A"/>
    <g stroke="#fff" strokeWidth="12" strokeLinecap="round"><path d="M268 540v20M308 540v20M348 540v20M388 540v20"/></g>
    <rect x="310" y="612" width="50" height="78" rx="25" fill="#8A3A54"/>
    {/* croissant sign */}
    <circle cx="335" cy="460" r="52" fill="#fff" stroke="#E0507A" strokeWidth="10"/>
    <path d="M300 470c6-26 22-38 35-38s29 12 35 38c-8-6-16-6-22-2-4-8-8-10-13-10s-9 2-13 10c-6-4-14-4-22 2z" fill="#F2B354" stroke="#C47A2C" strokeWidth="5" strokeLinejoin="round"/>
  </g>
  {/* market: green, front right */}
  <g>
    <rect x="604" y="520" width="170" height="170" rx="36" fill="#7ED0C0"/>
    <path d="M592 540a97 70 0 0 1 194 0z" fill="#2F9E8A"/>
    <g stroke="#fff" strokeWidth="12" strokeLinecap="round"><path d="M622 540v20M662 540v20M702 540v20M742 540v20"/></g>
    <rect x="664" y="612" width="50" height="78" rx="25" fill="#1F6B5E"/>
    {/* apple sign */}
    <circle cx="689" cy="460" r="52" fill="#fff" stroke="#2F9E8A" strokeWidth="10"/>
    <path d="M689 446c-12-10-36-6-36 18 0 20 16 36 26 36 4 0 6-2 10-2s6 2 10 2c10 0 26-16 26-36 0-24-24-28-36-18z" fill="#E8423B"/>
    <path d="M689 446c0-10 4-18 10-22" fill="none" stroke="#6B3A1E" strokeWidth="5" strokeLinecap="round"/>
    <path d="M694 432c10-8 22-6 24-2-8 8-18 8-24 2z" fill="#4FB84A"/>
  </g>

  

  <g transform="translate(512 860)"><g className="tt-car">
    <ellipse cx="0" cy="66" rx="124" ry="14" fill="#000" opacity=".2"/>
    <path d="M-124 24c0-24 16-38 40-42l22-4c10-38 36-62 74-62h16c38 0 62 22 74 62l22 4c24 4 40 18 40 42v14c0 12-10 22-22 22h-244c-12 0-22-10-22-22z" fill="#FFD23F" stroke="#fff" strokeWidth="12" strokeLinejoin="round" paintOrder="stroke"/>
    <path d="M-48-24c8-28 28-46 56-46h10c28 0 46 18 54 46z" fill="#BFEAFF"/>
    <path d="M14-70v46" stroke="#FFD23F" strokeWidth="8"/>
    <circle cx="-66" cy="60" r="32" fill="#2B2E3D" stroke="#fff" strokeWidth="8" paintOrder="stroke"/><circle cx="-66" cy="60" r="12" fill="#D9DDE6"/>
    <circle cx="74" cy="60" r="32" fill="#2B2E3D" stroke="#fff" strokeWidth="8" paintOrder="stroke"/><circle cx="74" cy="60" r="12" fill="#D9DDE6"/>
    <circle cx="124" cy="24" r="11" fill="#FFF2A8"/>
    <rect x="-112" y="14" width="18" height="10" rx="5" fill="#FF8A6A"/>
  </g></g>
    </svg>
  );
}

/** A small round town badge for the top bar. */
export function TownBadge({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="52" r="46" fill="#5DBB4E" />
      <circle cx="50" cy="50" r="44" fill="#A6E57A" />
      <circle cx="50" cy="52" r="34" fill="none" stroke="#5A607A" strokeWidth="9" />
      <circle cx="50" cy="52" r="34" fill="none" stroke="#FFE15C" strokeWidth="1.6" strokeDasharray="5 4" />
      <rect x="26" y="34" width="16" height="28" rx="6" fill="#A98BFF" /><path d="M26 40a8 7 0 0 1 16 0z" fill="#6F52D9" />
      <rect x="44" y="28" width="14" height="34" rx="6" fill="#FFA24A" /><path d="M44 34a7 7 0 0 1 14 0z" fill="#E0662F" />
      <rect x="60" y="38" width="16" height="24" rx="6" fill="#FF8FB1" /><path d="M58 42a10 7 0 0 1 20 0z" fill="#E0507A" />
      <rect x="38" y="76" width="24" height="12" rx="6" fill="#FFD23F" stroke="#fff" strokeWidth="2" />
      <circle cx="44" cy="88" r="3.4" fill="#2B2E3D" /><circle cx="56" cy="88" r="3.4" fill="#2B2E3D" />
    </svg>
  );
}
