import ipaddr from "ipaddr.js";

/** Addresses that ipaddr.js calls ordinary, but that we still refuse. */
const extraBlocked = [
  "168.63.129.16/32", // Azure host agent
  "192.88.99.0/24", // retired 6to4 relays
].map((cidr) => ipaddr.IPv4.parseCIDR(cidr));

/** True only for ordinary public internet addresses. Anything unknown is refused. */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  // Reads IPv4 written as ::ffff:a.b.c.d as plain IPv4.
  const ip = ipaddr.process(address);
  if (ip.range() !== "unicast") return false;
  if (ip instanceof ipaddr.IPv4) return !extraBlocked.some((block) => ip.match(block));
  // Only 2000::/3 is assigned for public use.
  return ip.match(ipaddr.IPv6.parseCIDR("2000::/3"));
}
