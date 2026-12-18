#!/usr/bin/env python3
"""Merge room/*.schematic (classic format) into one combined schematic:
3x3 grid, spacing 41, unified block-id mapping, tile entities offset."""
import gzip, json, struct, sys

def parse_nbt(data):
    p=[0]
    def rd(fmt):
        n=struct.calcsize(fmt); v=struct.unpack_from(fmt,data,p[0]); p[0]+=n; return v[0]
    def name():
        ln=rd('>H'); s=data[p[0]:p[0]+ln].decode('utf-8'); p[0]+=ln; return s
    def payload(t):
        if t==1: return ('b', rd('>b'))
        if t==2: return ('s', rd('>h'))
        if t==3: return ('i', rd('>i'))
        if t==4: return ('l', rd('>q'))
        if t==5: return ('f', rd('>f'))
        if t==6: return ('d', rd('>d'))
        if t==7:
            ln=rd('>i'); v=data[p[0]:p[0]+ln]; p[0]+=ln; return ('ba', bytes(v))
        if t==8: return ('str', name())
        if t==9:
            et=data[p[0]]; p[0]+=1; ln=rd('>i')
            return ('list', et, [payload(et) for _ in range(ln)])
        if t==10:
            items=[]
            while True:
                tt=data[p[0]]; p[0]+=1
                if tt==0: break
                nm=name(); items.append((nm, payload(tt)))
            return ('c', items)
        if t==11:
            ln=rd('>i'); v=struct.unpack_from(f'>{ln}i',data,p[0]); p[0]+=4*ln; return ('ia', list(v))
        if t==12:
            ln=rd('>i'); v=struct.unpack_from(f'>{ln}q',data,p[0]); p[0]+=8*ln; return ('la', list(v))
        raise ValueError('tag '+str(t))
    t=data[p[0]]; p[0]+=1; rootname=name()
    return (rootname, payload(t))

def write_nbt(root):
    out=bytearray()
    def wname(s):
        b=s.encode('utf-8'); out.extend(struct.pack('>H',len(b))); out.extend(b)
    def payload(tag,val):
        typ=val[0]
        if typ=='b': out.extend(struct.pack('>b',val[1]))
        elif typ=='s': out.extend(struct.pack('>h',val[1]))
        elif typ=='i': out.extend(struct.pack('>i',val[1]))
        elif typ=='l': out.extend(struct.pack('>q',val[1]))
        elif typ=='f': out.extend(struct.pack('>f',val[1]))
        elif typ=='d': out.extend(struct.pack('>d',val[1]))
        elif typ=='ba': out.extend(struct.pack('>i',len(val[1]))); out.extend(val[1])
        elif typ=='str': wname(val[1])
        elif typ=='list':
            out.append(val[1]); out.extend(struct.pack('>i',len(val[2])))
            for e in val[2]: payload(val[1], e)
        elif typ=='c':
            for nm,v in val[1]:
                out.append({ 'b':1,'s':2,'i':3,'l':4,'f':5,'d':6,'ba':7,'str':8,'list':9,'c':10,'ia':11,'la':12}[v[0]])
                wname(nm); payload(None,v)
            out.append(0)
        elif typ=='ia': out.extend(struct.pack('>i',len(val[1]))); out.extend(struct.pack(f'>{len(val[1])}i',*val[1]))
        elif typ=='la': out.extend(struct.pack('>i',len(val[1]))); out.extend(struct.pack(f'>{len(val[1])}q',*val[1]))
    out.append(10); wname(root[0]); payload(10,root[1])
    return bytes(out)

def get(c, key):
    for nm,v in c[1]:
        if nm==key: return v
    return None

def main():
    import glob
    rooms=[json.load(open(f)) for f in sorted(glob.glob('room/[0-9][0-9]-*/spec.json'))]
    ids=json.load(open('/tmp/opencode/gtnh_ids.json')) if False else None
    # GTNH ids from gtnh_ids.js GTNH_IDS part before alloc scope
    import re
    src=open('gtnh_ids.js').read()
    m=re.search(r'\{.*\}', src, re.S)
    GT=json.loads(m.group(0))
    order=[r['id'] for r in rooms]
    SP=41; COLS=3
    W=SP*2+37; L=SP*2+37; H=10
    # unified id allocation
    used={0}
    names={}
    def new_id(name):
        if name in names: return names[name]
        gid=GT.get(name)
        if gid is not None and gid<=4095 and gid not in used:
            names[name]=gid; used.add(gid); return gid
        i=1
        while i in used or i in GT.values(): i+=1
        names[name]=i; used.add(i); return i
    GTVALS=set(GT.values())
    def alloc(name):
        if name in names: return names[name]
        gid=GT.get(name)
        if gid is not None and 0<gid<=4095:
            names[name]=gid; return gid
        i=1
        while i<=4095 and (i in used_ids or i in GTVALS): i+=1
        names[name]=i; used_ids.add(i); return i
    used_ids=set()
    total=W*H*L
    blocks=bytearray(total); data=bytearray(total); add=bytearray((total+1)//2)
    tiles=[]
    for n,rid in enumerate(order):
        rootname,root=parse_nbt(gzip.open(f'room/{rid}/room.schematic','rb').read())
        comp=root
        Wd=get(comp,'Width')[1]; Hd=get(comp,'Height')[1]; Ld=get(comp,'Length')[1]
        B=get(comp,'Blocks')[1]; D=get(comp,'Data')[1]
        AB=get(comp,'AddBlocks')[1] if get(comp,'AddBlocks') else None
        mp=get(comp,'SchematicaMapping')
        inv={}
        if mp:
            for nm,v in mp[1]: inv[v[1]]=nm
        ox=(n%COLS)*SP; oz=(n//COLS)*SP
        for k in range(Ld):
            for j in range(Hd):
                for i in range(Wd):
                    si=(j*Ld+k)*Wd+i
                    nid=B[si] | ((((AB[si>>1]>> (0 if (si&1) else 4))&15)<<8) if AB else 0)
                    if nid==0: continue
                    nm=inv.get(nid)
                    if nm is None: print('WARN no name for id',nid,rid); continue
                    uid=alloc(nm)
                    di=((j)*L+(oz+k))*W+(ox+i)
                    blocks[di]=uid&255; data[di]=D[si]
                    if uid>255: add[di>>1] |= (uid>>8) << (4 if (di&1)==0 else 0)
        te=get(comp,'TileEntities')
        if te:
            for t in te[2]:
                # t is ('c', items) payload value
                items=[]
                for nm2,v2 in t[1]:
                    if nm2=='x': items.append((nm2,('i',v2[1]+ox)))
                    elif nm2=='z': items.append((nm2,('i',v2[1]+oz)))
                    else: items.append((nm2,v2))
                tiles.append(('c',items))
        print(rid,'offset',ox,oz,'tiles cumulative',len(tiles),'names',len(names))
    items=[
        ('Width',('s',W)),('Height',('s',H)),('Length',('s',L)),
        ('Materials',('str','Alpha')),
        ('Blocks',('ba',bytes(blocks))),('Data',('ba',bytes(data))),
        ('AddBlocks',('ba',bytes(add))),
        ('Entities',('list',10,[])),
        ('TileEntities',('list',10,tiles)),
        ('SchematicaMapping',('c',[(nm,('s',i)) for nm,i in sorted(names.items(), key=lambda kv: kv[1])])),
    ]
    out=write_nbt(('Schematic',('c',items)))
    with gzip.open('/tmp/opencode/all-rooms.schematic','wb') as f: f.write(out)
    nonzero=sum(1 for b in blocks if b) + sum(1 for idx in range(total) if not blocks[idx] and ((add[idx>>1]>> (0 if (idx&1) else 4))&15))
    print('W,H,L',W,H,L,'nonAir',nonzero,'tiles',len(tiles),'names',len(names),'bytes',len(out))

if __name__=='__main__':
    main()
