/* Archived: free-twig feature removed from generate_v2.js (2026-12-10).
   The user said free twigs render badly. Re-add if needed.
   Removed parameter:
     twigCount: 6
     addParam(['twigCount', 'Free twigs', 0, 20, 1, 'Tree']);
   Removed loop (was after the stair-support branch loop, before ends.forEach):
*/
for (let i = 0; i < P.twigCount; i++) {
  const a = rng() * TAU, yb = Math.round(y0 + 6 + rng() * (yRoof - y0 - 14)), len = 3 + rng() * 4, a2 = a + (rng() - 0.5) * 0.6;
  const p0 = P3(R + 0.5, a, yb), p2 = P3(R + 1 + len, a2, yb + 2 + rng() * 3), p1 = P3(R + 1 + len * 0.6, (a + a2) / 2, yb + 0.5);
  limb(p0, p1, p2, 0.75, 0.45); if (rng() < 0.8) tuft(p2, 1.5 + rng(), 1.1);
}
