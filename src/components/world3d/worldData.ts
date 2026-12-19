export type DistrictId =
  | 'overview'
  | 'plaza'
  | 'workshop'
  | 'launch'
  | 'domains'
  | 'observatory'
  | 'archive'
  | 'helper';

export interface WorldDistrict {
  id: Exclude<DistrictId, 'overview'>;
  label: string;
  title: string;
  tagline: string;
  description: string;
  exampleRoute: string;
  highlights: string[];
  accent: string;
  position: [number, number]; // [x, z] on the island
  cameraOffset: [number, number, number]; // offset from building top for smooth focus
  navTarget: 'home' | 'apps' | 'workshop' | 'launch' | 'domains' | 'observatory' | 'archive' | 'helper';
}

export const WORLD_RADIUS = 19.5;
export const WATER_LEVEL = 0.0;

/**
 * Smooth river centerline z(x) curving across the east-south meadow.
 */
export function riverCenterZ(x: number): number {
  return 6.2 + Math.sin(x * 0.22) * 2.1;
}

/**
 * Distance to the gentle curved brook running between the meadow and launch point.
 */
export function riverDistanceAt(x: number, z: number): number {
  // Only carve the brook along the eastern/southern arc where it connects the sea
  if (x < -11.5 || x > 18) return 99;
  const centerZ = riverCenterZ(x);
  return Math.abs(z - centerZ);
}

/**
 * Deterministic heightfield for the NAO ONE island so every building, tree,
 * path, and prop sits flush on the exact terrain surface.
 */
export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);

  // Organic coastline wobble so the island looks naturally sculpted
  const angle = Math.atan2(z, x);
  const coastWobble =
    Math.sin(angle * 3 + 0.5) * 1.4 +
    Math.cos(angle * 5 - 0.8) * 0.85 +
    Math.sin(angle * 2 - 1.1) * 0.7;
  const effectiveRadius = WORLD_RADIUS + coastWobble;

  // Base meadow plateau smoothly tapering below water level at shoreline
  let h = 1.65;
  if (r > effectiveRadius - 5.2) {
    const t = Math.min(1, Math.max(0, (r - (effectiveRadius - 5.2)) / 5.8));
    // Smooth cubic falloff to seabed
    const smooth = t * t * (3 - 2 * t);
    h = 1.65 - smooth * 3.15;
  }

  // Gentle rolling hill under the Observatory in the north-west quadrant
  const obsDist = Math.hypot(x - -8.5, z - -7.2);
  if (obsDist < 7.2) {
    const t = 1 - obsDist / 7.2;
    h += t * t * 2.35;
  }

  // Subtle elevated terrace under the Launch Station in the north-east quadrant
  const launchDist = Math.hypot(x - 9.2, z - -4.5);
  if (launchDist < 5.6) {
    const t = Math.min(1, Math.max(0, (5.6 - launchDist) / 2.6));
    h += t * t * (3 - 2 * t) * 0.75;
  }

  // Gentle central village plaza plateau
  const plazaDist = Math.hypot(x, z);
  if (plazaDist < 4.5 && h > 1.2) {
    h = 1.65;
  }

  // Carve the bright teal stream winding through the south-east meadow
  if (r < effectiveRadius - 0.8 && x > -9.5 && x < 17) {
    const dRiver = riverDistanceAt(x, z);
    const riverHalfWidth = 1.35;
    if (dRiver < riverHalfWidth + 1.1) {
      const t = Math.min(1, Math.max(0, 1 - dRiver / (riverHalfWidth + 1.1)));
      const smooth = t * t * (3 - 2 * t);
      h -= smooth * 1.95;
    }
  }

  return h;
}

export function isOnLand(x: number, z: number, minHeight = 0.55): boolean {
  return groundHeightAt(x, z) >= minHeight;
}

export const WORLD_DISTRICTS: WorldDistrict[] = [
  {
    id: 'plaza',
    label: 'Village Plaza',
    title: 'Home Island — Village Plaza',
    tagline: 'One calm hub for every app you create',
    description:
      'Your central digital home connects every tool, website, API, and game through one friendly world map. Jump straight into live counts, recent apps, and quick travel.',
    exampleRoute: 'nao.one',
    highlights: [
      'Real-time online, draft & failed counts',
      'Quick-travel to every district',
      'One-click Open App & Put Online actions',
    ],
    accent: '#257A4B',
    position: [0, 0],
    cameraOffset: [7.5, 5.2, 8.8],
    navTarget: 'home',
  },
  {
    id: 'workshop',
    label: 'Workshop',
    title: 'Workshop — Add & Build Projects',
    tagline: 'From idea, ZIP, or GitHub to ready-to-launch',
    description:
      'Start from a built-in website template, write HTML right in the browser, drop a ZIP archive, or inspect a public GitHub repo. Framework detection runs automatically.',
    exampleRoute: 'Workshop → New Project',
    highlights: [
      'Template starters & live HTML editor',
      'Path-traversal-safe ZIP upload scanning',
      'SSRF-safe GitHub framework inspection',
    ],
    accent: '#C96A08',
    position: [-8.2, 2.2],
    cameraOffset: [-6.8, 4.6, 8.2],
    navTarget: 'workshop',
  },
  {
    id: 'launch',
    label: 'Launch Station',
    title: 'Launch Station — Put Your App Online',
    tagline: '8-stage publishing with live logs & rollback',
    description:
      'Watch every safety check, build step, route update, and live health probe in real time. Versioned releases let you restore an older version with a single click.',
    exampleRoute: '/apps/your-app/',
    highlights: [
      'Instant live hosting for static & template sites',
      'Immutable versioned releases & rollback',
      'Non-root Dockerfile & Caddy bundle export',
    ],
    accent: '#1D5BD6',
    position: [9.2, -4.5],
    cameraOffset: [7.6, 6.2, 8.6],
    navTarget: 'launch',
  },
  {
    id: 'domains',
    label: 'Domain Town',
    title: 'Domain Town — Website Addresses',
    tagline: 'Clean links under one personal domain',
    description:
      'Give every project a memorable web address like portfolio.nao.one alongside instant local /apps/slug/ routes, plus copy-ready Caddy reverse-proxy config and DNS instructions.',
    exampleRoute: 'app.nao.one',
    highlights: [
      'Local path gateway ready immediately',
      'Custom subdomain route registry',
      'Auto-generated Caddy HTTPS proxy config',
    ],
    accent: '#2563EB',
    position: [10.4, 10.6],
    cameraOffset: [6.8, 5.2, 8.4],
    navTarget: 'domains',
  },
  {
    id: 'observatory',
    label: 'Observatory',
    title: 'Observatory — Real System Health',
    tagline: 'Live CPU, memory, uptime & HTTP probes',
    description:
      'Check how your server and published apps are actually doing right now—no fake charts, no guesswork, and no Linux terminal commands required.',
    exampleRoute: 'Live server telemetry',
    highlights: [
      'Actual CPU, RAM & disk measurements',
      'Live HTTP response & uptime probes',
      'Clear plain-English health labels',
    ],
    accent: '#0D8078',
    position: [-8.5, -7.2],
    cameraOffset: [-7.2, 5.6, 8.8],
    navTarget: 'observatory',
  },
  {
    id: 'archive',
    label: 'Archive House',
    title: 'Archive House — Backups & Shelf',
    tagline: 'Portable ZIP exports & safe archiving',
    description:
      'Download complete project bundles containing your source files, Dockerfile, and Caddyfile anytime—or shelve older apps and restore them back to your village later.',
    exampleRoute: 'project-bundle.zip',
    highlights: [
      'One-click portable self-host ZIP downloads',
      'Safe archive & restore workflow',
      'Confirmed permanent deletion guard',
    ],
    accent: '#B45309',
    position: [1.5, -9.8],
    cameraOffset: [5.4, 4.4, 8.2],
    navTarget: 'archive',
  },
  {
    id: 'helper',
    label: 'Helper Bot',
    title: 'Helper Bot — Plain-English Guide',
    tagline: 'Calm operations assistant when you need a hand',
    description:
      'Ask what went wrong with a build, how to connect a subdomain, or which project needs attention—always with owner-approved actions before anything changes.',
    exampleRoute: 'Ask Helper Bot',
    highlights: [
      'Reads real project & server context',
      'Plain-English answers for non-experts',
      'Human-approved suggested actions',
    ],
    accent: '#257A4B',
    position: [-1.2, 10.6],
    cameraOffset: [5.6, 4.2, 7.6],
    navTarget: 'helper',
  },
];

export const OVERVIEW_CAMERA = {
  position: [23.5, 19.5, 31.5] as [number, number, number],
  target: [0.5, 1.2, 0.8] as [number, number, number],
};

export function getDistrictCamera(id: DistrictId): {
  position: [number, number, number];
  target: [number, number, number];
} {
  if (id === 'overview') {
    return OVERVIEW_CAMERA;
  }
  const found = WORLD_DISTRICTS.find((d) => d.id === id);
  if (!found) {
    return OVERVIEW_CAMERA;
  }
  const [x, z] = found.position;
  const y = groundHeightAt(x, z);
  return {
    position: [x + found.cameraOffset[0], y + found.cameraOffset[1], z + found.cameraOffset[2]],
    target: [x, y + 1.5, z],
  };
}
