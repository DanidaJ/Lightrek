#!/usr/bin/env python3
"""Rebuild the Old Light data files.

  python3 build_data.py --hyg hygdata_v41.csv --out ../prototype            # stars.json + galaxy.jpg
  python3 build_data.py --out . --galaxy-size 4096 --only galaxy            # a sharper Milky Way

hygdata_v41.csv: https://codeberg.org/astronexus/hyg  (CC BY-SA 4.0, credit it in the product)
Needs: numpy, pillow
"""
import argparse, csv, json, math, os, re

G=dict(Alp='Alpha',Bet='Beta',Gam='Gamma',Del='Delta',Eps='Epsilon',Zet='Zeta',Eta='Eta',The='Theta',Iot='Iota',Kap='Kappa',Lam='Lambda',Mu='Mu',Nu='Nu',Xi='Xi',Omi='Omicron',Pi='Pi',Rho='Rho',Sig='Sigma',Tau='Tau',Ups='Upsilon',Phi='Phi',Chi='Chi',Psi='Psi',Ome='Omega')
C="And Andromedae,Ant Antliae,Aps Apodis,Aqr Aquarii,Aql Aquilae,Ara Arae,Ari Arietis,Aur Aurigae,Boo Boötis,Cae Caeli,Cam Camelopardalis,Cnc Cancri,CVn Canum Venaticorum,CMa Canis Majoris,CMi Canis Minoris,Cap Capricorni,Car Carinae,Cas Cassiopeiae,Cen Centauri,Cep Cephei,Cet Ceti,Cha Chamaeleontis,Cir Circini,Col Columbae,Com Comae Berenices,CrA Coronae Australis,CrB Coronae Borealis,Crv Corvi,Crt Crateris,Cru Crucis,Cyg Cygni,Del Delphini,Dor Doradus,Dra Draconis,Equ Equulei,Eri Eridani,For Fornacis,Gem Geminorum,Gru Gruis,Her Herculis,Hor Horologii,Hya Hydrae,Hyi Hydri,Ind Indi,Lac Lacertae,Leo Leonis,LMi Leonis Minoris,Lep Leporis,Lib Librae,Lup Lupi,Lyn Lyncis,Lyr Lyrae,Men Mensae,Mic Microscopii,Mon Monocerotis,Mus Muscae,Nor Normae,Oct Octantis,Oph Ophiuchi,Ori Orionis,Pav Pavonis,Peg Pegasi,Per Persei,Phe Phoenicis,Pic Pictoris,Psc Piscium,PsA Piscis Austrini,Pup Puppis,Pyx Pyxidis,Ret Reticuli,Sge Sagittae,Sgr Sagittarii,Sco Scorpii,Scl Sculptoris,Sct Scuti,Ser Serpentis,Sex Sextantis,Tau Tauri,Tel Telescopii,Tri Trianguli,TrA Trianguli Australis,Tuc Tucanae,UMa Ursae Majoris,UMi Ursae Minoris,Vel Velorum,Vir Virginis,Vol Volantis,Vul Vulpeculae"
C=dict(x.split(' ',1) for x in C.split(','))
def bayer(b,fl,con):
    g=C.get(con)
    if not g: return ''
    m=re.match(r'([A-Za-z]+)-?(\d*)',b or '')
    if m and m[1] in G: return f"{G[m[1]]}{m[2]} {g}"
    return f"{fl} {g}" if fl else ''

def stars(path,out):
    """[x, y, z (light-years, J2000 equatorial), apparent magnitude, B-V colour, name]"""
    near,far=[],[]
    for r in csv.DictReader(open(path,encoding='utf-8')):
        try: pc=float(r['dist']); m=float(r['mag'])
        except ValueError: continue
        d=pc*3.26156
        try: ci=round(float(r['ci']),2)
        except ValueError: ci=None
        p=[float(r[k])*3.26156 for k in 'xyz']
        if .1<d<=112:
            n=r['proper']
            if n=='Toliman': continue                      # Alpha Centauri B, drawn as one star with A
            n={'Rigil Kentaurus':'Alpha Centauri','Ran':'Epsilon Eridani'}.get(n,n)
            if not n and m<=6: n=bayer(r['bayer'],r['flam'],r['con'])
            near.append((d,[*(round(v,2) for v in p),round(m,1),.8 if ci is None else ci,n]))
        elif d>112 and m<=6.5:
            k=3000/d if d>300000 else 6000/d if d>6000 else 1   # no measured distance: parked 3,000 ly out
            far.append([*(round(v*k,1) for v in p),round(m,1),.5 if ci is None else ci,r['proper'] if m<3 else ''])
    near.sort(key=lambda r:r[0]); far.sort(key=lambda r:r[3]); rows=[r for _,r in near]+far
    with open(os.path.join(out,'stars.json'),'w',encoding='utf-8') as f:
        f.write('[\n'+',\n'.join(json.dumps(r,separators=(',',':'),ensure_ascii=False) for r in rows)+'\n]')
    print(len(near),'stars within 112 ly,',len(far),'naked-eye stars beyond')

def galaxy(out,size):
    import numpy as np
    from PIL import Image
    # --- Milky Way, face on from galactic north. Sun at (0,+8.2) kpc; four arms, 12.5 deg pitch, bar ~28 deg (Reid et al. 2019 layout)
    N=size; L=18.5; rng=np.random.default_rng(7)
    ax=np.linspace(-L,L,N,dtype=np.float32); X,Y=np.meshgrid(ax,-ax); R=np.hypot(X,Y)+1e-4; B=np.arctan2(X,Y)   # beta, clockwise from the Sun
    def noise(cells,seed):
        g=np.random.default_rng(seed).random((cells+1,cells+1),dtype=np.float32)
        return np.asarray(Image.fromarray(g).resize((N,N),3))
    def fbm(c,seed,o=5):
        s=0;a=1;t=0
        for i in range(o): s=s+a*noise(c*2**i,seed+i);t+=a;a*=.55
        return s/t
    # swirl the noise along the arms
    tan=math.tan(math.radians(12.5)); 
    def swirl(img,amt=1.0):
        th=B+np.log(R)/tan*amt*.22; u=((R*np.sin(th))/L+1)/2*(N-1); v=((-R*np.cos(th))/L+1)/2*(N-1)
        return img[np.clip(v,0,N-1).astype(int),np.clip(u,0,N-1).astype(int)]
    n1=swirl(fbm(10,1)); n2=swirl(fbm(34,20)); n3=swirl(fbm(70,40,4))
    wob=(n1-.5)*.34
    phase=(np.log(R/9.95)+wob*.35)/tan+B            # 0 on the Perseus arm, steps of pi/2 per arm
    def arm(k,width):
        d=(phase-k*math.pi/2+math.pi)%(2*math.pi)-math.pi
        return np.exp(-(d*tan*R/np.sqrt(1+tan*tan)/width)**2)
    w=.42+.045*R
    A=[arm(0,w*1.05),arm(1,w*.8),arm(2,w*1.1),arm(3,w*.8)]    # Perseus, Outer/Norma, Scutum-Centaurus, Sagittarius
    strong=1.0*A[0]+.62*A[1]+1.05*A[2]+.72*A[3]
    db=(B+math.pi)%(2*math.pi)-math.pi
    spur=np.exp(-((R-8.45*np.exp(-db*math.tan(math.radians(11))))/.33)**2)*np.exp(-((db+.05)/.42)**2)
    disc=np.exp(-R/4.2)*(1-.45*np.exp(-(R/3.2)**2)); inner=1/(1+np.exp(-(R-3.1)/.45)); edge=1/(1+np.exp((R-14.6-(n1-.5)*5)/.75))
    t=math.radians(28); bx=X*math.sin(t)+Y*math.cos(t); by=X*math.cos(t)-Y*math.sin(t)
    bar=np.exp(-((np.abs(bx)/4.5)**4+(np.abs(by)/.72)**2)); bulge=np.exp(-(np.hypot(bx/1.15,by/.8))**1.2)
    clump=(.35+1.5*np.clip(n2-.28,0,1)**1.3)*(.55+.9*n3)
    armL=strong*inner*edge*clump*np.exp(-R/9.5)*1.75+spur*clump*.62
    base=disc*edge*1.25*(.8+.4*n2)
    dust=np.clip(sum(np.exp(-((((phase-k*math.pi/2+.42+math.pi)%(2*math.pi)-math.pi)*tan*R)/(w*.42))**2) for k in range(4))*inner*(.3+1.3*n3)*edge,0,1)
    old=np.stack([base*c for c in (1.0,.84,.62)],-1)+np.stack([(bar*.85+bulge*1.5)*c for c in (1.0,.83,.57)],-1)
    blue=np.stack([armL*c for c in (.60,.78,1.0)],-1)
    h2=np.clip(noise(150,70)-.83,0,1)*7*np.clip(strong+spur-.45,0,1)*inner*edge*np.exp(-R/11)
    img=(old+blue)*(1-.62*dust[...,None])+np.stack([h2*1.0,h2*.38,h2*.5],-1)
    img=1-np.exp(-img*1.25); img*=np.clip((L-R)/2.2,0,1)[...,None]
    # speckle of unresolved stars
    sp=rng.random((N,N),dtype=np.float32); img+=((sp>.9965)*rng.random((N,N))*.55*np.clip(img.mean(-1)*2.2,0,1))[...,None]
    out8=(np.clip(img,0,1)**.92*255).astype(np.uint8); Image.fromarray(out8).save(os.path.join(out,'galaxy.jpg'),quality=86)
    print('galaxy.jpg',size,'px, 37 kpc across, seen from galactic north, Sun at (0, +8.2) kpc')

if __name__=='__main__':
    a=argparse.ArgumentParser(); a.add_argument('--hyg'); a.add_argument('--out',default='.'); a.add_argument('--galaxy-size',type=int,default=1600); a.add_argument('--only',choices=['stars','galaxy'])
    o=a.parse_args()
    if o.only!='galaxy':
        if not o.hyg: a.error('--hyg is required to build the star list')
        stars(o.hyg,o.out)
    if o.only!='stars': galaxy(o.out,o.galaxy_size)
