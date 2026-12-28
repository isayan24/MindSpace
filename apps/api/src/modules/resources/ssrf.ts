import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * Checks whether an IPv4 address belongs to a private, loopback, link-local,
 * cloud metadata, or reserved subnet.
 */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true; // Malformed IP is treated as unsafe
  }

  const a = parts[0];
  const b = parts[1];
  const c = parts[2];
  if (a === undefined || b === undefined || c === undefined) {
    return true;
  }

  // 0.0.0.0/8 (Broadcast/this host)
  if (a === 0) return true;

  // 10.0.0.0/8 (Private-Use)
  if (a === 10) return true;

  // 100.64.0.0/10 (Shared Address Space / CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;

  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;

  // 169.254.0.0/16 (Link-Local & Cloud Metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;

  // 172.16.0.0/12 (Private-Use 172.16.0.0 – 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) return true;

  // 192.0.0.0/24 (IETF Protocol Assignments)
  if (a === 192 && b === 0 && parts[2] === 0) return true;

  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && parts[2] === 2) return true;

  // 192.168.0.0/16 (Private-Use)
  if (a === 192 && b === 168) return true;

  // 198.18.0.0/15 (Benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;

  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && parts[2] === 100) return true;

  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && parts[2] === 113) return true;

  // 224.0.0.0/4 (Multicast 224.0.0.0 - 239.255.255.255)
  if (a >= 224 && a <= 239) return true;

  // 240.0.0.0/4 (Reserved / Future Use 240.0.0.0 - 255.255.255.255)
  if (a >= 240) return true;

  return false;
}

/**
 * Parses an IPv6 address literal (without brackets) into 8 16-bit hextets.
 * Supports compressed `::` notation and embedded dotted-quad IPv4 suffixes.
 */
function parseIPv6Hextets(ip: string): number[] | null {
  const cleaned = ip.split('%')[0]?.trim().toLowerCase() ?? '';
  if (!cleaned) return null;

  const doubleColonParts = cleaned.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSegmentList = (seg: string): number[] | null => {
    if (!seg) return [];
    const parts = seg.split(':');
    const out: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      if (part.includes('.')) {
        if (i !== parts.length - 1 || !net.isIPv4(part)) return null;
        const octets = part.split('.').map((o) => Number.parseInt(o, 10));
        out.push(((octets[0]! << 8) | octets[1]!) & 0xffff);
        out.push(((octets[2]! << 8) | octets[3]!) & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
        out.push(Number.parseInt(part, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const full = parseSegmentList(doubleColonParts[0]!);
    return full && full.length === 8 ? full : null;
  }

  const head = parseSegmentList(doubleColonParts[0]!);
  const tail = parseSegmentList(doubleColonParts[1]!);
  if (!head || !tail) return null;
  const missing = 8 - (head.length + tail.length);
  if (missing < 1) return null;
  return [...head, ...new Array<number>(missing).fill(0), ...tail];
}

function hextetsToIPv4(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

/**
 * Checks whether an IPv6 address belongs to a private, loopback, link-local,
 * multicast, documentation, NAT64, 6to4, Teredo, or IPv4-mapped private subnet.
 */
function isPrivateIPv6(ip: string): boolean {
  const h = parseIPv6Hextets(ip);
  if (!h || h.length !== 8) return true; // Malformed IPv6 treated as unsafe

  const [h0, h1, h2, h3, h4, h5, h6, h7] = h as [
    number, number, number, number, number, number, number, number,
  ];

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && h6 === 0 && (h7 === 0 || h7 === 1)) {
    return true;
  }

  // ::/96 (deprecated IPv4-compatible)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6 — handles BOTH dotted-quad and hex forms like ::ffff:7f00:1)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
    return isPrivateIPv4(hextetsToIPv4(h6, h7));
  }

  // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64)
  if (h0 === 0x0064 && h1 === 0xff9b && (h2 === 1 || (h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0))) {
    return true;
  }

  // 100::/64 (Discard-Only)
  if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) {
    return true;
  }

  // 2001::/32 (Teredo) and 2001:db8::/32 (Documentation)
  if (h0 === 0x2001 && (h1 === 0x0000 || h1 === 0x0db8)) {
    return true;
  }

  // 2002::/16 (6to4 — embeds IPv4 in h1:h2)
  if (h0 === 0x2002) {
    return isPrivateIPv4(hextetsToIPv4(h1, h2));
  }

  // fc00::/7 (Unique Local Address)
  if ((h0 & 0xfe00) === 0xfc00) return true;

  // fe80::/10 (Link-Local)
  if ((h0 & 0xffc0) === 0xfe80) return true;

  // ff00::/8 (Multicast)
  if ((h0 & 0xff00) === 0xff00) return true;

  return false;
}

export interface ResolvedSafeUrl {
  url: URL;
  hostname: string;
  pinnedAddress: { address: string; family: 4 | 6 } | null;
}

/**
 * Validates a target URL against SSRF attacks and returns the resolved IP address
 * so callers can pin the socket connection (preventing DNS rebinding TOCTOU).
 */
export async function validateAndResolveSafeUrl(urlString: string): Promise<ResolvedSafeUrl> {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Forbidden protocol "${parsed.protocol}". Only HTTP and HTTPS are permitted.`);
  }

  // Strip IPv6 brackets (`[::1]` -> `::1`) and trailing DNS root dot (`localhost.` -> `localhost`)
  const rawHost = parsed.hostname.toLowerCase();
  const unbracketed =
    rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost;
  const hostname = unbracketed.replace(/\.+$/, '');

  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Target hostname is restricted (SSRF protection).');
  }

  // If hostname is directly an IP literal
  if (net.isIPv4(hostname)) {
    if (isPrivateIPv4(hostname)) {
      throw new Error('Target IP address is restricted (SSRF protection).');
    }
    return { url: parsed, hostname, pinnedAddress: { address: hostname, family: 4 } };
  }

  if (net.isIPv6(hostname)) {
    if (isPrivateIPv6(hostname)) {
      throw new Error('Target IP address is restricted (SSRF protection).');
    }
    return { url: parsed, hostname, pinnedAddress: { address: hostname, family: 6 } };
  }

  // Resolve hostname through DNS
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch (err) {
    throw new Error(`Failed to resolve DNS for host "${hostname}": ${(err as Error).message}`);
  }

  if (!addresses || addresses.length === 0) {
    throw new Error(`DNS lookup returned no addresses for host "${hostname}".`);
  }

  for (const { address, family } of addresses) {
    if (family === 4 && isPrivateIPv4(address)) {
      throw new Error(`Target host resolves to restricted private address ${address} (SSRF protection).`);
    }
    if (family === 6 && isPrivateIPv6(address)) {
      throw new Error(`Target host resolves to restricted IPv6 address ${address} (SSRF protection).`);
    }
  }

  const first = addresses[0]!;
  return {
    url: parsed,
    hostname,
    pinnedAddress: {
      address: first.address,
      family: first.family === 6 ? 6 : 4,
    },
  };
}

/**
 * Validates a target URL against SSRF attacks:
 * 1. Requires http: or https: protocol.
 * 2. Normalizes trailing dots and bracketed IPv6 literals.
 * 3. Resolves hostname via DNS and asserts all resolved IPs are public and safe.
 */
export async function validateSafeUrl(urlString: string): Promise<URL> {
  const resolved = await validateAndResolveSafeUrl(urlString);
  return resolved.url;
}
