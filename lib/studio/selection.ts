// Full original fingerprints identify the intake photos, never their captions.
// The preview simulates saving these six most recently, newest first.
export const openingHash = "bbf5adfa94a65c1bf8c010ecf1c984a3b2ddc1720c8e85b5e5b6204c1644f640";
export const previewOrder = [
  "824b46c3d13fa37293cb873856072bc5ac80129faab5cb3f8b4f4eb660612799",
  openingHash,
  "5c7625e8d994ddbaf52875424856ae4c566131d77251bb62d18d7454027d881a",
  "ed52e0b7e37d906b3d8a472794f003da2e5c93058075fcce14ba4463a16e5d42",
  "76ae3650e7cd9710bb6de7dbc252f10ddb5a0e3cdf386285b725dc533c30e1ee",
  "8db71dfb8177db491cd8f8544aaedf5691b919617607eea27ce17f2fa72d4285",
];

export function byPreviewOrder(a: { hash: string }, b: { hash: string }) {
  const rank = (hash: string) => {
    const index = previewOrder.indexOf(hash);
    return index < 0 ? previewOrder.length : index;
  };
  return rank(a.hash) - rank(b.hash);
}

// Once matched and reviewed, pin the saved record across photo replacements.
// A missing or hidden pin falls back to normal publication order, never a copy.
export function openingSelection() {
  const id = process.env.STUDIO_FEATURED_ARTWORK_ID?.trim();
  return id ? { id } : { imageHash: openingHash };
}
