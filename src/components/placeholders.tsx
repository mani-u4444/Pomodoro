/**
 * Compatibility shim. Nothing imports this directly; it exists so any stale
 * build artifact referencing it still resolves to a harmless empty component.
 */
export function BigStatless() {
  return null;
}

export default BigStatless;
