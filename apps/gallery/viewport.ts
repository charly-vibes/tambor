/**
 * The gallery's render viewport constant (tambor-cie.2): the demo stage
 * size every gallery demo, docs embed and bench scene pins — consumers
 * pass it as the mount's explicit `size` and their backend container
 * size for pixel parity with the gallery (consolidate-public-surface
 * 2.2: the library mount ships no default; VIEWPORT is a gallery
 * constant, never a library default).
 */
export const VIEWPORT: readonly [number, number] = [300, 300];
