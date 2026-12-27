// Public keys that may sign a Kural 2 release (SHA256SUMS.sig). Only key #1: its private half is in the GitHub environment "release", which
// only v* tags can use, and build-2.yml signs with it. Key #0 stays in 1.x alone (extension/lib/release-keys.js): any workflow on a branch
// can read its private half (docs/release-signing.md). More than one so that a key can be changed: add the new one, release, later take the old one out.
module.exports = { RELEASE_PUBLIC_KEYS: [
  `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAPc3bDBZuFD6x0+sc9xFu+F5FgHTjw0Ti3y9YBZbuQqI=
-----END PUBLIC KEY-----`,
] };
