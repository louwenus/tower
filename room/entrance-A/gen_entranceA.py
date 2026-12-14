#!/usr/bin/env python3
"""Generator proposal: Entrance Hall Concept A 'Root Cathedral'.
Plan coords: centre (0,0), floor surface y=0, south +z entrance, north -z apse.
Output: /tmp/opencode/pass3/entrance-A.json
"""
import json, math, collections, pathlib

OUT = pathlib.Path("/tmp/opencode/pass3/entrance-A.json")

cells = {}   # (x,y,z) -> dict
def setc(x,y,z,reg,meta,role,**kw):
    d = {"x":int(x),"y":int(y),"z":int(z),"reg":reg,"meta":int(meta),"role":role}
    d.update(kw)
    cells[(int(x),int(y),int(z))] = d
def delc(x,y,z):
    cells.pop((int(x),int(y),int(z)), None)
def has(x,y,z): return (x,y,z) in cells

# Palette (all verified later against gtnh_blocks + gtnh_meta)
GREAT_LOG   = ("Thaumcraft:blockMagicalLog",0)
SILV_LOG    = ("Thaumcraft:blockMagicalLog",1)
SILV_KNOT   = ("Thaumcraft:blockMagicalLog",2)
GREAT_PLANK = ("Thaumcraft:blockWoodenDevice",6)
SILV_PLANK  = ("Thaumcraft:blockWoodenDevice",7)
ARCANE_BLK  = ("Thaumcraft:blockCosmeticSolid",6)   # Arcane Stone Block
ARCANE_BRK  = ("Thaumcraft:blockCosmeticSolid",7)   # Arcane Stone Bricks
THAUMIUM    = ("Thaumcraft:blockCosmeticSolid",4)
LIVROCK_CH  = ("Botania:livingrock",4)              # Chiseled Livingrock Brick
LIVROCK_BR  = ("Botania:livingrock",1)              # Livingrock Brick
POL_BASALT  = ("Botania:stone",5)                   # Polished Basalt
LIVINGWOOD  = ("Botania:livingwood",0)
QUARTZ      = ("minecraft:quartz_block",0)
QUARTZ_CH   = ("minecraft:quartz_block",1)
GLOWSTONE   = ("minecraft:glowstone",0)
MANAGLASS   = ("Botania:manaGlass",0)
CANDLE      = ("Thaumcraft:blockCandle",0)
ARCLAMP     = ("Thaumcraft:blockMetalDevice",7)
SILV_LEAF   = ("Thaumcraft:blockMagicalLeaves",1)
GREAT_LEAF  = ("Thaumcraft:blockMagicalLeaves",0)
SILV_SLABTOP= ("Thaumcraft:blockCosmeticSlabWood",9)  # silverwood slab (top half)
SILV_STAIR  = ("Thaumcraft:blockStairsSilverwood",0)
AGON7       = ("Ztones:tile.agonBlock",7)
ELEVATOR    = ("OpenBlocks:elevator",10)
CHANDELIER  = ("ExtraUtilities:chandelier",0)
DOOR        = ("CarpentersBlocks:blockCarpentersDoor",0)
CRYSTAL_ORD = ("Thaumcraft:blockCrystal",4)
CRYSTAL_AIR = ("Thaumcraft:blockCrystal",0)
JAR         = ("Thaumcraft:blockJar",0)

def in_ring(x,z,r2lo,r2hi):
    r2=x*x+z*z
    return r2lo < r2 <= r2hi

WALL_LO, WALL_HI = 156, 182      # 12.5< r <=13.5
BARK_LO, BARK_HI = 210, 240      # 14.5< r <=15.5  (cardinal cells at |x|=15 / |z|=15)
CAV_LO, CAV_HI = WALL_HI, BARK_LO

# ---------- y0 floor ----------
for x in range(-16,17):
    for z in range(-16,17):
        r2=x*x+z*z
        if r2<=WALL_HI:
            if r2>WALL_LO:
                setc(x,0,z,*LIVROCK_CH,"floorBorderRing livingrock under wall ring")
            else:
                setc(x,0,z,*POL_BASALT,"floorField polished basalt (Botania:stone@5)")
        elif BARK_LO < r2 <= BARK_HI:
            m = SILV_KNOT if (abs(x)+2*abs(z))%11==0 else GREAT_LOG
            setc(x,0,z,*m,"barkRingFloor greatwood log (exterior shell base)")
        # cavity ring r 13.5..14.5 deliberately empty at y0 (hidden trunk cavity)

# floor inlay rings (dotted)
for (x,y,z),d in list(cells.items()):
    if y!=0: continue
    r2=x*x+z*z
    if 30 < r2 <= 38 and (x+z)%2==0:
        setc(x,0,z,*QUARTZ_CH,"floorInlayRing r~5.8 chiseled quartz dotted")
    elif 90 < r2 <= 110 and (x+z)%2==0:
        setc(x,0,z,*QUARTZ_CH,"floorInlayRing r~10 chiseled quartz dotted")

# axial aisle: even axis x=-1,0 (door centre between -1 and 0), south door -> apse steps
for z in range(-9,13):
    for x in (-1,0):
        if has(x,0,z):
            setc(x,0,z,*QUARTZ,"aisleRunner quartz axial aisle south door to apse steps")
    for x in (-2,1):
        if has(x,0,z) and z%2==0:
            setc(x,0,z,*QUARTZ_CH,"aisleEdge chiseled quartz dotted edge")

# elevator disc r<=3.2 at y0 ONLY (centre column above kept clear y1..y5)
for x in range(-4,5):
    for z in range(-4,5):
        if x*x+z*z<=10:
            if x==0 and z==0:
                setc(x,0,z,*ELEVATOR,"elevatorCore purple elevator (disc centre)")
            else:
                setc(x,0,z,*AGON7,"elevatorDiscRing disc ring y0 only (airspace above clear)")

# entrance threshold + exterior stoop (south, +z)
for x in range(-2,2):
    for z in (13,14,15):
        setc(x,0,z,*QUARTZ_CH,"entranceThreshold chiseled quartz at south portal")
    setc(x,0,16,*QUARTZ,"entranceStoop exterior quartz stoop south of portal (approach by orchestrator)")

# ---------- interior wall ring y1..y5 ----------
wallmat = {1:LIVROCK_CH, 2:ARCANE_BRK, 3:ARCANE_BLK, 4:LIVROCK_BR, 5:ARCANE_BRK}
for x in range(-14,15):
    for z in range(-14,15):
        if not in_ring(x,z,WALL_LO,WALL_HI): continue
        for y in range(1,6):
            reg,meta = wallmat[y]
            role = f"wallRing y{y} interior wall (RG2-style, r12.5-13.5)"
            # silverwood pilaster strips aligned with nave column rows on E/W walls
            if y<=5 and abs(x)>=12 and z in (-6,0,6):
                reg,meta = SILV_LOG; role = "wallPilaster silverwood log strip (column-row bay)"
            setc(x,y,z,reg,meta,role)

# ---------- bark exterior ring y1..y6 (+floor already) ----------
for x in range(-16,17):
    for z in range(-16,17):
        if not in_ring(x,z,BARK_LO,BARK_HI): continue
        for y in range(1,7):
            if (abs(x)+2*abs(z))%11==0 and y<6:
                setc(x,y,z,*SILV_KNOT,"barkRing silverwood-knot greatwood log (exterior shell r15)")
            else:
                setc(x,y,z,*GREAT_LOG,"barkRing greatwood log exterior shell r15 (y1-6, floor y0, taper y7-8)")

# bark taper above ceiling: y7 parity ring over cavity, y8 sparse stub ring (cell-budget trim, see notes)
for x in range(-16,17):
    for z in range(-16,17):
        if in_ring(x,z,WALL_HI,BARK_LO) and x%3==0:
            setc(x,7,z,*GREAT_LOG,"barkTaperRing y7 sparse taper over cavity (solidify if budget allows)")
        if in_ring(x,z,WALL_HI,BARK_LO) and x%4==0:
            setc(x,8,z,*GREAT_LOG,"barkStubRing y8 sparse continuation stub for trunk above")

# root flare bumps (exterior, r~16) y0..y2 taper
bumps = [(16,0),(-16,0),(0,-16),(11,-11),(-11,-11),(11,11),(-11,11)]
for (x,z) in bumps:
    setc(x,0,z,*GREAT_LOG,"rootFlareBump exterior greatwood root at base")
    setc(x,1,z,*GREAT_LOG,"rootFlareBump exterior greatwood root at base")
# cavity wall ties (silverwood through cavity ring, below window sills / at mid height)
ties = [(14,0),(-14,0),(10,-10),(-10,-10),(10,10),(-10,10),(0,-14)]
for (x,z) in ties:
    setc(x,1,z,*SILV_LOG,"wallTie silverwood through trunk cavity (bark<->interior wall)")
for (x,z) in [(14,0),(-14,0),(0,-14)]:
    setc(x,3,z,*SILV_LOG,"wallTie silverwood through trunk cavity (bark<->interior wall)")

# ---------- y6 ceiling disc (r<=13.5) with greatwood ribs ----------
for x in range(-14,15):
    for z in range(-14,15):
        r2=x*x+z*z
        if r2>WALL_HI: continue
        if r2>WALL_LO:
            setc(x,6,z,*LIVROCK_CH,"ceilingEdge livingrock wall-top band at y6")
        elif x in (-5,4) or z in (-6,0,6) or x in (-1,0):
            setc(x,6,z,*GREAT_LOG,"ceilingRib greatwood rib at y6 (column/transverse/aisle ribs)")
        elif x%4==0 and z%4==0 and r2<110:
            setc(x,6,z,*GLOWSTONE,"ceilingGlowInset glowstone coffer dot at y6")
        else:
            setc(x,6,z,*ARCANE_BLK,"ceilingField arcane stone at y6 (plenum y7-8 above)")

# hidden EU chandelier in plenum
setc(0,8,0,*CHANDELIER,"spawnChandelier")

# ---------- windows: tall lancet slits y4..y5 (sill y3, header y6), glass through wall+cavity+bark ----------
windows = [
 ("E", (13,0),(14,0),(15,0)),
 ("W", (-13,0),(-14,0),(-15,0)),
 ("NE",(9,-9),(10,-10),(11,-11)),
 ("NW",(-9,-9),(-10,-10),(-11,-11)),
 ("SE",(9,9),(10,10),(11,11)),
 ("SW",(-9,9),(-10,10),(-11,11)),
 ("N", (0,-13),(0,-14),(0,-15)),
]
for (label,w,c,b) in windows:
    # jambs: cardinal neighbours that lie in the same ring become silverwood at y4-5
    for (px,pz,lo,hi) in [(w[0],w[1],WALL_LO,WALL_HI),(b[0],b[1],BARK_LO,BARK_HI)]:
        for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)):
            nx,nz = px+dx,pz+dz
            if in_ring(nx,nz,lo,hi) and not (nx==w[0] and nz==w[1]) and not (nx==b[0] and nz==b[1]):
                for y in (4,5):
                    setc(nx,y,nz,*SILV_LOG,f"windowJamb{label} silverwood jamb framing lancet")
    for y in (4,5):
        setc(w[0],y,w[1],*MANAGLASS,f"lancetWindowGlass{label} manaGlass_botania clerestory slit y{y} (wall)")
        setc(c[0],y,c[1],*MANAGLASS,f"lancetWindowGlass{label} manaGlass_botania clerestory slit y{y} (cavity throat)")
        setc(b[0],y,b[1],*MANAGLASS,f"lancetWindowGlass{label} manaGlass_botania clerestory slit y{y} (bark)")
    # sill y3 silverwood, header y6 silverwood (wall side overrides ceiling edge)
    setc(w[0],3,w[1],*SILV_LOG,f"windowSill{label} silverwood sill")
    setc(b[0],3,b[1],*SILV_LOG,f"windowSill{label} silverwood sill (bark)")
    setc(w[0],6,w[1],*SILV_LOG,f"windowHeader{label} silverwood header at ceiling edge")

# ---------- south entrance portal (z=15 bark plane, doors facing -z into hall) ----------
# clear passage through interior wall (z13) and cavity (z14) for door columns x=-1,0 at y1-2
for x in (-1,0):
    for y in (1,2):
        delc(x,y,13); delc(x,y,14)
# jambs x=-2 (west) and x=1 (east), mirrored about axis -0.5
for x in (-2,1):
    for y in (1,2,3,4):
        setc(x,y,15,*SILV_LOG,"portalJamb silverwood jamb at south entrance (bark plane z15)")
        setc(x,y,13,*SILV_LOG,"portalJamb silverwood jamb at south entrance (interior wall z13)")
    for y in (1,2,3):
        setc(x,y,14,*SILV_LOG,"portalJamb silverwood tunnel lining through cavity z14")
# lintel y3 + header y4 across portal (door columns included)
for x in range(-2,2):
    for z in (13,14,15):
        setc(x,3,z,*SILV_LOG,"portalLintel silverwood lintel over south doors (y3)")
        setc(x,4,z,*GREAT_LOG,"portalHeader greatwood header over south portal (y4)")
# double carpenter doors: bottom y1 + top y2 per leaf (exporter dedups column, setCarpenterDoor writes both)
for x in (-1,0):
    for y in (1,2):
        setc(x,y,15,*DOOR,"cablePitDoor",
             shape="thin", textureViaMaterial=True,
             material={"reg":SILV_PLANK[0],"meta":SILV_PLANK[1]},
             facing={"dx":0,"dz":-1})
# stoop lantern pedestals flanking exterior approach
for x in (-3,2):
    setc(x,0,16,*LIVROCK_CH,"portalLanternBase livingrock stoop pedestal")
    setc(x,1,16,*SILV_LOG,"portalLanternPillar silverwood stoop pillar")
    setc(x,2,16,*ARCLAMP,"portalLantern arcane lamp on stoop pillar")

# ---------- nave columns (paired, x=-5 / mirror 4), full height with branch corbels ----------
for cx in (-5,4):
    inward = 1 if cx<0 else -1
    for cz in (-6,0,6):
        for y in range(1,5):
            setc(cx,y,cz,*SILV_LOG,"naveColumn silverwood log column full height y1-4")
        setc(cx,5,cz,*SILV_SLABTOP,"naveColumnCapital silverwood slab capital at y5 under ceiling rib")
        setc(cx+inward,5,cz,*SILV_LOG,"columnBranchCorbel silverwood branch corbel reaching to aisle rib at y5")

# hanging fixtures at y5 only (attached under y6 ceiling), centre disc column r<=3.5 kept clear
for (x,z) in [(-4,-4),(3,-4),(-4,4),(3,4)]:
    setc(x,5,z,*ARCLAMP,"hangingArcaneLamp under ceiling rib at y5 (not over centre disc)")
for (x,z) in [(-4,-8),(3,-8),(-1,8),(0,8)]:
    # ( -1,8)/(0,8) are r=8 from centre, south aisle hanging candles; (-4,-8) north aisle
    setc(x,5,z,*CANDLE,"hangingCandle under ceiling at y5 (aisle, clear of centre disc)")

# (column-foot lamps omitted for cell budget; hanging lamps at y5 + apse lamps remain)

# ---------- side mezzanine galleries (deck y3, E/W walls) ----------
# west deck x=-12..-10, east deck x=9..11 (mirror about -0.5); skip cells claimed by wall ring
for z in range(-5,7):
    for x in (-12,-11,-10):
        if x*x+z*z<=WALL_LO:
            if x==-10:
                setc(x,3,z,*GREAT_LOG,"mezzanineDeckEdge greatwood beam inner edge at y3")
            else:
                setc(x,3,z,*SILV_PLANK,"mezzanineDeck silverwood plank gallery floor at y3 (west)")
    for x in (9,10,11):
        if x*x+z*z<=WALL_LO:
            if x==9:
                setc(x,3,z,*GREAT_LOG,"mezzanineDeckEdge greatwood beam inner edge at y3")
            else:
                setc(x,3,z,*SILV_PLANK,"mezzanineDeck silverwood plank gallery floor at y3 (east)")
# support pillars under inner edge
for (x,z) in [(-10,-4),(-10,0),(-10,4),(9,-4),(9,0),(9,4)]:
    for y in (1,2):
        setc(x,y,z,*SILV_LOG,"mezzanineSupportPillar silverwood under deck y1-2")
# landings (stair top arrives east/west onto deck south end)
setc(-9,3,6,*SILV_PLANK,"mezzanineLanding west stair landing plank at y3")
setc(8,3,6,*SILV_PLANK,"mezzanineLanding east stair landing plank at y3")

# ---------- stair runs up to galleries (ascending north -z, facing=ascent dir, meta0 + facing field) ----------
# west stair x=-9, east stair x=8 (mirror about -0.5)
stair_steps = [(10,0),(9,1),(8,2),(7,2)]   # (z,y)
for (z,y) in stair_steps:
    setc(-9,y,z,*SILV_STAIR,"mezzanineStairW silverwood stair ascending north (-z) to west gallery; facing=ascent -z",
         facing={"dx":0,"dz":-1})
    setc(8,y,z,*SILV_STAIR,"mezzanineStairE silverwood stair ascending north (-z) to east gallery; facing=ascent -z",
         facing={"dx":0,"dz":-1})

# ---------- Tree Heart apse focal (north -z, axis x=-1,0) ----------
# step1 (y1) x=-3..2, z=-10..-12 livingrock; step2 (y2) x=-2..1, z=-11..-12 arcane
for x in range(-3,3):
    for z in (-10,-11,-12):
        setc(x,1,z,*LIVROCK_CH,"apseStep1 livingrock chiseled step to Tree Heart (raised +1)")
for x in range(-2,2):
    for z in (-11,-12):
        setc(x,2,z,*ARCANE_BRK,"apseStep2 arcane brick step to Tree Heart (raised +2 surface)")
# trunk: double silverwood trunk x=-1,0 z=-12, y1..y5 (knot accent y3)
for x in (-1,0):
    for y in range(1,6):
        if y==3:
            setc(x,y,-12,*SILV_KNOT,"treeHeartTrunk silverwood knot accent at Tree Heart")
        else:
            setc(x,y,-12,*SILV_LOG,"treeHeartTrunk silverwood trunk continuing through apse (y1-5)")
# root buttresses (greatwood) on step1
for (x,z) in [(-2,-11),(1,-11),(-2,-13),(1,-13),(-3,-12),(2,-12),(-1,-10),(0,-10)]:
    setc(x,1,z,*GREAT_LOG,"treeHeartRoot greatwood root buttress on apse step")
# canopy leaves y5 (perimeter greatwood, inner silverwood), hanging corners y4
# NOTE: canopy stays off the north wall ring (z=-13 row is wall/window, incl. N lancet at (0,-13))
for x in range(-2,2):
    for z in (-12,-11,-10):
        if x in (-1,0) and z==-12: continue
        m = GREAT_LEAF if (z==-10 or x in (-2,1)) else SILV_LEAF
        setc(x,5,z,*m,"treeHeartCanopy magical leaves canopy at y5 under ceiling (apse only, clear of centre disc)")
for (x,z) in [(-2,-11),(1,-11)]:
    setc(x,4,z,*SILV_LEAF,"treeHeartCanopyHanging silverwood leaves hanging cluster below canopy y4")
# quartz inlay on step2 top ring around trunk is step2 itself; glow lamps + candles on steps
for (x,z,y) in [(-3,-10,2),(2,-10,2)]:
    setc(x,y,z,*ARCLAMP,"treeHeartLamp arcane lamp on apse step corners")
for (x,z) in [(-2,-10),(1,-10)]:
    setc(x,2,z,*CANDLE,"treeHeartCandle tallow candle on apse step1 front edge")
for (x,z) in [(-2,-11),(1,-11)]:
    # NOTE roots occupy (-2,1,-11)/(1,1,-11); candles sit on step2 surface at y3
    setc(x,3,z,*CANDLE,"treeHeartCandle tallow candle flanking trunk on apse step2")
# ritual jars + crystals flanking apse on floor
setc(-4,1,-9,*JAR,"apseJar warded jar flanking apse steps west")
setc(3,1,-9,*JAR,"apseJar warded jar flanking apse steps east (mirror)")
setc(-4,1,-10,*CRYSTAL_ORD,"apseCrystal Order crystal cluster at Tree Heart floor west")
setc(3,1,-10,*CRYSTAL_AIR,"apseCrystal Air crystal cluster at Tree Heart floor east")

# ---------- centre-column guard: remove any cell r<=3.5 at y1..y5 except none expected ----------
for (x,y,z) in list(cells.keys()):
    if 1<=y<=5 and x*x+z*z<=12:
        del cells[(x,y,z)]

# ---------- micros (FMP): gallery + stair rails, deck brackets, chandelier chain ----------
micro = []
def add_micro(x,y,z,role,parts):
    micro.append({"x":x,"y":y,"z":z,"reg":THAUMIUM[0],"meta":THAUMIUM[1],"role":role,
                  "part":{"type":"parts","parts":parts}})

# west gallery rail: inner edge x=-10, y4, z=-5..4 (opening z5-6 at stair landing)
# parts (all pairs size-sum<=8, occlusion-safe): top edge along z (x=P,y=P) idx7 brass,
# bottom edge along z (x=P,y=N) idx5 thaumium, bottom posts corners PNN idx4 / PPN idx5 thaumium (size3)
for z in range(-5,5):
    add_micro(-10,4,z,"mezzanineRailW FMP rail ~1 high on west gallery inner edge (opening at south stair landing z5-6)",[
        {"kind":"edge","size":2,"idx":7,"reg":"gregtech:gt.blockmetal1","meta":15},
        {"kind":"edge","size":2,"idx":5,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
        {"kind":"corner","size":3,"idx":4,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
        {"kind":"corner","size":3,"idx":5,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
    ])
    # east gallery rail: inner edge x=9 (west face x=N): top z-edge idx6, bottom idx4, posts NNN0/NNP2
    add_micro(9,4,z,"mezzanineRailE FMP rail ~1 high on east gallery inner edge (opening at south stair landing z5-6)",[
        {"kind":"edge","size":2,"idx":6,"reg":"gregtech:gt.blockmetal1","meta":15},
        {"kind":"edge","size":2,"idx":4,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
        {"kind":"corner","size":3,"idx":0,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
        {"kind":"corner","size":3,"idx":2,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
    ])
# stair side rails (nave side of each stair run)
for z,y in [(9,2),(8,3)]:
    add_micro(-8,y,z,"stairRailW FMP rail beside west mezzanine stair (nave side)",[
        {"kind":"edge","size":2,"idx":7,"reg":"gregtech:gt.blockmetal1","meta":15},
        {"kind":"corner","size":3,"idx":4,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
        {"kind":"corner","size":3,"idx":5,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
    ])
    add_micro(7,y,z,"stairRailE FMP rail beside east mezzanine stair (nave side)",[
        {"kind":"edge","size":2,"idx":6,"reg":"gregtech:gt.blockmetal1","meta":15},
        {"kind":"corner","size":3,"idx":0,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
        {"kind":"corner","size":3,"idx":2,"reg":THAUMIUM[0],"meta":THAUMIUM[1]},
    ])
# under-deck bracket studs (single corner each, nave side of support pillars)
for z in (-4,0,4):
    add_micro(-9,2,z,"mezzanineBracketW single thaumium corner bracket stud under west deck edge",[
        {"kind":"corner","size":4,"idx":4,"reg":THAUMIUM[0],"meta":THAUMIUM[1]}])
    add_micro(8,2,z,"mezzanineBracketE single thaumium corner bracket stud under east deck edge",[
        {"kind":"corner","size":4,"idx":0,"reg":THAUMIUM[0],"meta":THAUMIUM[1]}])
# chandelier chain in plenum (single vertical edge part)
add_micro(0,7,0,"chandelierChain single thaumium edge chain between ceiling y6 and hidden chandelier y8",[
    {"kind":"edge","size":3,"idx":0,"reg":THAUMIUM[0],"meta":THAUMIUM[1]}])

cell_list = [cells[k] for k in sorted(cells.keys(), key=lambda k:(k[1],k[2],k[0]))]
micro_list = sorted(micro, key=lambda m:(m["y"],m["z"],m["x"]))

notes = [
 "Concept A 'Root Cathedral' adapted to orchestrator spec (not concept-file west-door variant): single-axis nave, grand south (+z) portal, Tree Heart apse at north (-z), side mezzanines on E/W walls. Plan coords centre (0,0), floor surface y=0.",
 "Shell: bark ring r14.5-15.5 (cardinal |15|) y0-6 greatwood log + root bumps to r16 at base; trunk cavity ring r13.5-14.5 mostly empty with silverwood wall ties; interior wall ring r12.5-13.5 y1-5 (livingrock/arcane bands, silverwood pilasters at column rows); ceiling disc r<=13.5 at y6 with greatwood ribs; plenum y7-8 above ceiling.",
 "Bark y7/y8: y7 sparse taper ring + y8 sparse stub ring over cavity are a CELL-BUDGET suggestion for the trunk-above continuation (solidify cap ring if orchestrator budget allows); they are not a sealed roof cap. Chandelier cell (0,8,0) sits in plenum centre.",
 "Centre column guard: elevator disc is y0 only (OpenBlocks:elevator@10 at (0,0,0), Ztones agon@7 ring r<=3.2); NO cells at r<=3.5, y1-5. Hanging lamps/candles are at y5 only, attached under y6 ceiling, all at r>=5 from centre.",
 "Entrance: portal opening x=-1,0 through wall z13 / cavity z14 / bark z15; double CarpentersBlocks doors at z=+15, y1 (bottom) + y2 (top) per leaf, role cablePitDoor, material Thaumcraft:blockWoodenDevice@7 (silverwood planks), facing {dx:0,dz:-1} = inward/north, plus shape/thin+textureViaMaterial per build_rooms.js convention (exporter dedups door column and writes both halves via setCarpenterDoor). Silverwood jambs at x=-2,1, lintel y3, greatwood header y4, quartz threshold y0, exterior stoop+lanterns at z16 (within bounds; ground approach/terrain is orchestrator's).",
 "Even-axis nave: door/aisle/Tree Heart trunk are centred between x=-1 and x=0 (2-wide doors), while the circular shell and elevator are centred on (0,0). East nave furniture mirrors west via x'=-1-x; circular shell mirrors via x'=-x. Minor half-cell asymmetries at diagonal wall cells are inherent to the rasterised circle.",
 "Mezzanines: deck slabs at y3 along E/W walls (west x=-12..-10, east x=9..11, z=-6..6 clipped by wall ring), greatwood inner edge beam, silverwood support pillars y1-2. Railings are FMP micros at y4 on the inner edge, ~1 block high, with an opening at the south landing (z5-6).",
 "Stairs: silverwood stairs (Thaumcraft:blockStairsSilverwood@0) at west x=-9 / east x=8 ascending north: (z10,y0),(z9,y1),(z8,y2),(z7,y2 plateau) then landing plank y3 at z6 stepping west/east onto deck. Facing field {dx:0,dz:-1} is documented as ASCENT direction (meta left 0 for exact gtnh_blocks pair validity; orchestrator converter should map ascent-north to its stair meta/facing convention and check render).",
 "Windows: 7 tall lancet slits y4-5 (Botania:manaGlass@0 through wall+cavity+bark at E,W,NE,NW,SE,SW,N), silverwood jambs/sill y3/header y6. North lancet sits behind Tree Heart canopy trunk.",
 "Tree Heart: raised apse steps (livingrock y1, arcane y2) at north, double silverwood trunk x=-1,0 z=-12 y1-5 (knot @2 at y3), greatwood root buttresses, magical-leaves canopy y5 + hanging clusters y4, arcane lamps/candles/jars/crystals flanking. Apse is well clear of the centre elevator disc (trunk z=-12).",
 "Micros: only Thaumcraft:blockCosmeticSolid@4 (thaumium, TC cosmetic set) and gregtech:gt.blockmetal1@15 (brass top rails) are used; every part size 2-4 (never 8), face/corner/edge idx in range, no exact duplicate parts in a cell, and every multi-part cell has all pair size-sums <=8 (occlusion-safe regardless of material pair per microblock_limits.py; single-part cells trivially safe). Rail edge idx derivation: z-axis edges are group idx4-7 (mask x+y fixed); west inner face is x=P, east inner face is x=N.",
 "Deco-cheat palette only; no survival-cost filtering attempted. No IC2 pipes/TESR blocks are used except the hidden ExtraUtilities chandelier (TESR-exempt per brief) and OpenBlocks elevator specified by orchestrator.",
]
out = {
    "bounds": {"x0":-18,"y0":-1,"z0":-18,"x1":18,"y1":8,"z1":18},
    "cells": cell_list,
    "micro": micro_list,
    "notes": notes,
}
OUT.write_text(json.dumps(out,indent=1))
print(f"cells={len(cell_list)} micro={len(micro_list)}")
print("by y:", sorted(collections.Counter(c['y'] for c in cell_list).items()))
print("by reg@meta top:", collections.Counter((c['reg'],c['meta']) for c in cell_list).most_common(25))
# bounds check actual extents
for ax in ('x','z'):
    vals=[c[ax] for c in cell_list]
    print(ax, min(vals), max(vals))
print("y extents", min(c['y'] for c in cell_list), max(c['y'] for c in cell_list))
