# Tree stack — entrance + 8 rooms

Decision (2026-12-15): the tower is built by stacking the large entrance hall
(`entrance-B/`, standalone base, arbitrary dimensions — not generator-fitted)
and 8 of the 9 themed rooms. **12-tallow-ossuary is dropped** (its signature
bells are unreliable prototypes; it duplicated 04's dark single-slit niche —
04's realised library gloom is kept instead). Per-room evaluations:
`/tmp/opencode/tree_eval/*.md` (regenerate from agent reports if /tmp wipes).

Stack order, bottom → top:

| # | Room | Modification | Rationale |
|---|---|---|---|
| base | entrance-B Arcane Atrium | none (NEITHER) | Ø39 base; centre lift aligns with rooms; needs exterior root-flare/buttress tree-base treatment |
| 1 | 03-silverwood-conservatory | **ECCENTRIC elevator (+2,−2)** az315 | living continuation of entrance tree shrine; frees centre for hero planting bed |
| 2 | 09-nether-relay-antechamber | **EXTEND R12** | relay/transit over base; R12 opens perimeter processional band around hexagram; altar eye rebuilt as framed recessed panel |
| 3 | 07-amber-foundry-hall | **ECCENTRIC elevator (−3,−1)** | early-industry low; old centre becomes casting-pool hero, smeltery crescent east |
| 4 | 04-eldritch-archive | none (NEITHER) | lower-mid dark library; needs layered light + focal wall opposite tunnel |
| 5 | 13-mv-grid | none (NEITHER) | tech low-mid on cable spine; needs readable console light + FMB screens |
| 6 | 14-boilerheart | **EXTEND R12** | mid-stack industry; R12 un-flattens machinery niches from wall |
| 7 | 01-astral-observatory | none (NEITHER) | contemplative cap below top; needs focal wall opposite tunnel + dome star hierarchy |
| 8 | 10-mana-glasshouse | **EXTEND R13** | top, canopy-level glasshouse; only works extended (window-cluster piers, garden radial depth) |

Builder support (`build_rooms.js`, commit after 55f308e): per-room
`spec.radius` (default 11; RG factory `RGfor(R)`, loop bounds, pilaster/pit
search radii) and `spec.elevatorOffset {dx,dz}` (elevator cell + centre-disc
definition in floor pass, inlay/trapdoor guards, validator; plenum chandelier
stays at (0,8,0) — audit re-verifies coverage). Functional cells (elevator,
trapdoor hatch, carpenter doors/garage) are snapshot-restored after the
custom-cell/micro passes so agent carving cannot overwrite them (fixed:
01 elevator, 03/10 trapdoor hatch overwritten by Cray@9/livingwood in plans).

Eccentric note: the lift cell jogs between floors — reads as trunk lean,
consistent with BUILD_PRACTICES' leaning/twisted trunk. Disc airspace
(dist≤3 around the offset centre, y1–5) stays clear in those rooms; the old
centre becomes ordinary floor (hero bed in 03, casting hero in 07).

## As built (2026-12-16)

Merged schematic `tree/tree.schematic` (54×109×54, world X[−27..26] Y[−1..107]
Z[−27..26], install offset −(−27,−1,−27)) via `tools/build_tree.js` + forked
TowerGen (`tools/tree_fork/`, stepped-band RG, tangential doorSquares). Regenerated
doors (seed 2929, foot 42.1°): k1 03:85.8° → rotate **+180°** (tunnel 130°, residual
+44.2°, connector); k2 09:132.4° rot 0; k3 07:177.1° rot 0; k4 04:222.0° rot **+90°**;
k5 13:267.9° rot 0; k6 14:313.0° rot **0°** (flipped from predicted +90 — balcony stays
90°, windows 45/135/200/315, pit 0°); k7 01:356.5° rot 0; k8 10:41.8° rot **+180°**.
Full details + carved-cell counts: `tree/README.md`. Elevator ride behaviour
(jogs/range through solid ceilings) still unverified in-game — helix is primary.

Rejected options (per-room eval scores): 01 diameter 4/eccentric 3 (97.8%
open air — extension buys emptiness); 04 diameter 3 (shelves wall-bound);
09 eccentric 1 (centred hexagram + tunnel↔altar axis is the composition);
10 eccentric 2 (centred petal rings); 12 eccentric 1 (bells ring centre);
13 diameter 5/eccentric 4; 14 eccentric 3 (concentric halo); entrance
extension 2/eccentric 2 (Ø39 fits; offset lift dead-ends vs room above).
