# Bakes the 3D body from the CC0 MakeHuman base mesh (see assets/CREDITS.md).
#   python3 tools/bake.py <mpfb2 data folder> assets      ->  body.bin (mesh, rig, UVs), relief.webp (muscle relief), muscles.png (which muscle each point is)
# The muscle layout below is original to this app: each belly is a line from origin to insertion with a width, laid over the skin.
import json,gzip,struct,sys,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, distance_transform_edt
D=sys.argv[1]; OUT=sys.argv[2]; TEX=int(sys.argv[3]) if len(sys.argv)>3 else 2048
V=[];VT=[];Q=[];QT=[];grp=None
for l in open(D+'/3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt': VT.append([float(x) for x in p[1:3]])
    elif p[0]=='g': grp=p[1]
    elif p[0]=='f' and grp=='body': Q.append([int(x.split('/')[0])-1 for x in p[1:]]); QT.append([int(x.split('/')[1])-1 for x in p[1:]])
V=np.array(V);VT=np.array(VT)
def tgt(path,w):
    for l in gzip.open(D+'/targets/'+path+'.target.gz','rt'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#': V[int(p[0])]+=w*np.array([float(x) for x in p[1:]])
m='macrodetails/'
for e in('caucasian','african','asian'): tgt(m+e+'-male-young',1/3)
mw=.86
for mu,w in(('maxmuscle',mw),('averagemuscle',1-mw)):
    tgt(m+f'universal-male-young-{mu}-averageweight',w*.55); tgt(m+f'universal-male-young-{mu}-minweight',w*.45)
    tgt(m+f'proportions/male-young-{mu}-averageweight-idealproportions',w*.8)
tgt('torso/torso-muscle-pectoral-incr',.45); tgt('torso/torso-muscle-dorsi-incr',.5); tgt('stomach/stomach-tone-incr',.6)
for s in'lr':
    tgt(f'arms/{s}-upperarm-shoulder-muscle-incr',.4); tgt(f'arms/{s}-upperarm-muscle-incr',.25); tgt(f'legs/{s}-lowerleg-muscle-incr',.3); tgt(f'legs/{s}-upperleg-muscle-incr',.2)
rig=json.load(open(D+'/rigs/standard/rig.game_engine.json')); rig=rig.get('bones',rig)
grpv=json.load(open(D+'/mesh_metadata/basemesh_vertex_groups.json'))
def pt(h):
    if h['strategy']=='CUBE': a,b=grpv[h['cube_name']][0]; return V[a:b+1].mean(0)
    return V[h.get('vertex_indices') or [h['vertex_index']]].mean(0)
order=[]
def add(n):
    if n in order: return
    if rig[n]['parent']: add(rig[n]['parent'])
    order.append(n)
for n in rig: add(n)
H={n:pt(rig[n]['head']) for n in order};T={n:pt(rig[n]['tail']) for n in order}
wj=json.load(open(D+'/rigs/standard/weights.game_engine.json'))['weights']
W=np.zeros((len(V),len(order)))
for n,l in wj.items():
    if n in order:
        for i,w in l: W[i,order.index(n)]+=w
hi=order.index('head')
# Head: take the face off. A smooth mannequin head is built below and sits over the neck.
bv=np.unique(np.concatenate([np.array(q) for q in Q])); ys=V[bv,1]; S0=1.79/(ys.max()-ys.min()); Y0=ys.min()
def world(p): return np.array(p)/S0+[0,Y0,0]
yy_=(V[:,1]-Y0)*S0; j_=(yy_>1.52)&(np.abs(V[:,0])*S0<.12); lim_=.079-.25*(yy_-1.52); V[j_,2]=np.where(V[j_,2]*S0>lim_[j_],lim_[j_]+.12*(V[j_,2]*S0-lim_[j_]),V[j_,2]*S0)/S0 # the jaw folds back into the neck
cutv=set(bv[((V[bv,1]-Y0)*S0>1.652-.55*(V[bv,2]*S0+.03))&((V[bv,1]-Y0)*S0>1.50)&(np.abs(V[bv,0])*S0<.12)]); keep=[i for i,q in enumerate(Q) if not any(v in cutv for v in q)]; Q=[Q[i] for i in keep]; QT=[QT[i] for i in keep]
NL,NA=18,28; c0=np.array([0,1.675,.055])
def sdf(p):
    e=[np.linalg.norm((p-np.array(c))/np.array(r_),axis=1)-1 for c,r_ in(((0,1.702,.044),(.0765,.0885,.099)),((0,1.636,.074),(.060,.086,.070)),((0,1.655,.05),(.066,.075,.075)))]; e=np.stack(e)*.08; return -.012*np.log(np.exp(-e/.012).sum(0))
base=len(V); hvts=[]
for a in range(NL+1):
    th=np.pi*(a+.0001)/(NL+.0002)
    for b in range(NA):
        ph=2*np.pi*b/NA; dr=np.array([np.sin(th)*np.sin(ph),np.cos(th),np.sin(th)*np.cos(ph)]); lo,hi2=0.,.2
        for _ in range(26):
            mm=(lo+hi2)/2
            if sdf((c0+dr*mm)[None])[0]<0: lo=mm
            else: hi2=mm
        hvts.append(world(c0+dr*lo))
V=np.concatenate([V,np.array(hvts)]); w_=np.zeros((len(hvts),len(order))); w_[:,hi]=1; W=np.concatenate([W,w_]); blank=len(VT); VT=np.concatenate([VT,[[.985,.02]]])
for a in range(NL):
    for b in range(NA): Q.append([base+a*NA+b,base+(a+1)*NA+b,base+(a+1)*NA+(b+1)%NA,base+a*NA+(b+1)%NA]); QT.append([blank]*4)
used=sorted({i for q in Q for i in q}); mp={o:i for i,o in enumerate(used)}
quads=[[mp[i] for i in (q if len(q)==4 else q+[q[2]])] for q in Q]; QT=[(q if len(q)==4 else q+[q[2]]) for q in QT]
P=V[used].copy(); W=W[used]; W[W.sum(1)==0,hi]=1
nb=[set() for _ in used]
for q in quads:
    for a in range(4):
        b=(a+1)%4
        if q[a]!=q[b]: nb[q[a]].add(q[b]); nb[q[b]].add(q[a])
y0=P[:,1].min(); sc=S0; P=(P-[0,y0,0])*sc
f=lambda p:[round(float(x),5) for x in (np.array(p)-[0,y0,0])*sc]
bones=[{'n':n,'p':order.index(rig[n]['parent']) if rig[n]['parent'] else -1,'h':f(H[n]),'t':f(T[n])} for n in order]
hw=np.clip((.99-P[:,1])/.03,0,1)*np.clip((P[:,1]-.80)/.03,0,1)*np.clip((.07-np.abs(P[:,0]))/.02,0,1)*np.clip((P[:,2]-.0)/.03,0,1)
for sx in(1,-1): hw=np.maximum(hw,np.clip(1.6-np.hypot(P[:,0]-sx*.12,P[:,1]-1.32)/.022,0,1)*(P[:,2]>.05))
hw=np.maximum(hw,np.clip(1.6-np.hypot(P[:,0],P[:,1]-1.075)/.022,0,1)*(P[:,2]>.05))
for _ in range(40): P=P+(np.array([P[list(n)].mean(0) if w>0 else P[i] for i,(n,w) in enumerate(zip(nb,hw))])-P)*(.6*hw)[:,None]
idx=np.argsort(-W,1)[:,:4]; ww=np.take_along_axis(W,idx,1); ww/=ww.sum(1,keepdims=True)
wi=np.round(ww*255).astype(int); wi[:,0]+=255-wi.sum(1)
mn=P.min(0);mx=P.max(0); pq=np.round((P-mn)/(mx-mn)*65535).astype('<u2')
# UVs: one per vertex, plus a list of the corners that sit on a seam
uvv=np.full((len(P),2),-1.); ex=[]
for fi,(q,t) in enumerate(zip(quads,QT)):
    for e in range(4):
        uv=VT[t[e]]
        if uvv[q[e],0]<0: uvv[q[e]]=uv
        elif np.abs(uvv[q[e]]-uv).max()>1e-6: ex.append((fi*4+e,uv))
u16=lambda a:np.round(np.clip(a,0,1)*65535).astype('<u2')
hdr=json.dumps({'nv':len(P),'nq':len(quads),'nx':len(ex),'min':mn.tolist(),'max':mx.tolist(),'bones':bones}).encode(); hdr+=b' '*(-len(hdr)%4)
open(OUT+'/body.bin','wb').write(struct.pack('<I',len(hdr))+hdr+np.array([e[0] for e in ex],'<u4').tobytes()+pq.tobytes()+np.array(quads,'<u2').tobytes()+idx.astype('u1').tobytes()+wi.astype('u1').tobytes()+u16(uvv).tobytes()+u16(np.array([e[1] for e in ex]).reshape(-1,2)).tobytes())
print('mesh',len(P),len(quads),'seam corners',len(ex))

# ---------- surface texels
quads=np.array(quads); UV=np.array([[VT[i] for i in t] for t in QT]); N=np.zeros_like(P)
fn=np.cross(P[quads[:,2]]-P[quads[:,0]],P[quads[:,3]]-P[quads[:,1]])
for e in range(4): np.add.at(N,quads[:,e],fn)
N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
pos=np.zeros((TEX,TEX,3),'f4'); nor=np.zeros((TEX,TEX,3),'f4'); cov=np.zeros((TEX,TEX),bool); lim=np.zeros((TEX,TEX),'u1')
B={b['n']:np.array(b['h']) for b in bones}; bi={n:i for i,n in enumerate(order)}
def kind(n): return 1 if 'upperarm' in n else 2 if 'lowerarm' in n else 3 if 'thigh' in n else 4 if 'calf' in n else 5 if any(k in n for k in('hand','thumb','index','middle','ring','pinky')) else 6 if 'foot' in n or 'ball' in n else 7 if 'head' in n else 0
KW=np.zeros((len(P),8)); 
for n,i in bi.items(): KW[:,kind(n)]+=W[:,i]
KW/=KW.sum(1,keepdims=True); lims=np.zeros((TEX,TEX,8),'f4')
for q,t in zip(quads,UV):
    for tri in((0,1,2),(0,2,3)):
        a,b_,c_=[t[k]*[TEX,-TEX]+[0,TEX]-.5 for k in tri]; det=(b_[0]-a[0])*(c_[1]-a[1])-(c_[0]-a[0])*(b_[1]-a[1])
        if abs(det)<1e-9: continue
        lo=np.maximum(np.floor(np.minimum(np.minimum(a,b_),c_)).astype(int),0); hi_=np.minimum(np.ceil(np.maximum(np.maximum(a,b_),c_)).astype(int)+1,TEX)
        X,Y=np.meshgrid(np.arange(lo[0],hi_[0]),np.arange(lo[1],hi_[1])); w1=((X-a[0])*(c_[1]-a[1])-(c_[0]-a[0])*(Y-a[1]))/det; w2=((b_[0]-a[0])*(Y-a[1])-(X-a[0])*(b_[1]-a[1]))/det; w0=1-w1-w2
        ok=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4); 
        if not ok.any(): continue
        wgt=np.stack([w0[ok],w1[ok],w2[ok]],1); vi=q[list(tri)]; pos[Y[ok],X[ok]]=wgt@P[vi]; nor[Y[ok],X[ok]]=wgt@N[vi]; lims[Y[ok],X[ok]]=wgt@KW[vi]; cov[Y[ok],X[ok]]=True
print('texels covered',round(cov.mean(),3))
tp=pos[cov].astype('f8'); tn=nor[cov]; tn/=np.linalg.norm(tn,axis=1,keepdims=True); tl=lims[cov]; side=np.where(tp[:,0]<0,-1,1); tp[:,0]*=side; tn[:,0]*=side # work on the left half, mirrored

# ---------- landmarks -> points on the skin
vs=P.copy(); vn=N.copy(); L=vs[:,0]>=-.002; vs=vs[L]; vn=vn[L]; vk=KW[L]
def frame(a,b,ref): ax=B[b]-B[a]; ln=np.linalg.norm(ax); ax=ax/ln; x=ref-ax*(ref@ax); x/=np.linalg.norm(x); return B[a],ax,ln,x,np.cross(ax,x)
FA=frame('upperarm_l','lowerarm_l',np.array([1.,1,0])); FF=frame('lowerarm_l','hand_l',np.array([1.,1,0])); FT=frame('thigh_l','calf_l',np.array([0,0,1.])); FC=frame('calf_l','foot_l',np.array([0,0,1.]))
def limb(F,ks,sgn):
    o,ax,ln,x,y=F; d=vs-o; t=d@ax/ln; ang=np.degrees(np.arctan2(d@y*sgn,d@x)); rad=np.hypot(d@x,d@y); w=vk[:,ks].sum(1)
    def g(tt,aa): da=(ang-aa+180)%360-180; k=np.argsort(((t-tt)*ln)**2+(np.radians(da)*np.maximum(rad,.03))**2+(w<.25)*1)[:5]; return vs[k].mean(0)
    return g
def sg(F,v): return 1 if F[4]@np.array(v,float)>0 else -1
A=limb(FA,[1,0],sg(FA,[0,0,1])); F_=limb(FF,[2,1],1); Th=limb(FT,[3,0],sg(FT,[1,0,0])); Ca=limb(FC,[4,3],sg(FC,[1,0,0]))
def proj(ax,s,kk=(0,1,3)):
    def g(a,b): m=(vn[:,ax]*s>.05)&(vk[:,list(kk)].sum(1)>.5); o=[i for i in range(3) if i!=ax]; k=np.argsort((vs[:,o[0]]-a)**2+(vs[:,o[1]]-b)**2+(~m)*1)[:4]; return vs[k].mean(0)
    return g
Fr=proj(2,1); Bk=proj(2,-1); Sd=lambda y,z: proj(0,1,(0,))(y,z)   # front (x,y), back (x,y), side (y,z)
ID=dict(chestU=1,chestM=2,deltF=3,deltS=4,deltR=5,lats=6,upperBack=7,lowerBack=8,biceps=9,triceps=10,forearms=11,abs=12,quads=13,hams=14,glutes=15,calves=16,obliques=17)
MU=[]
def mu(g,pts,w,h=1.,ends=(.35,.35),sharp=.5): MU.append((ID.get(g,0),[np.array(p) for p in pts],w,h,ends,sharp))
exec(open(__file__.replace('bake.py','muscles.py')).read())

# ---------- lay the bellies on the skin
tree=cKDTree(tp); vt=cKDTree(vs); n=len(tp); best=np.zeros(n); second=np.zeros(n); mid=np.zeros(n,'i4'); gid=np.zeros(n,'u1'); stri=np.zeros(n); GH=np.zeros((60,n),'f4'); bare=20
rng=np.random.default_rng(4)
for mi,(g,pts,w,h,ends,sharp) in enumerate(MU):
    pts=np.array(pts); seg=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]; s=np.linspace(0,1,120)
    if len(pts)>2:
        from scipy.interpolate import PchipInterpolator; C=PchipInterpolator(seg/seg[-1],pts)(s)
    else: C=pts[0]+(pts[1]-pts[0])*s[:,None]
    dd,ii=vt.query(C,k=6); wq=1/(dd+.004); wq/=wq.sum(1,keepdims=True); Cn=(vn[ii]*wq[...,None]).sum(1); Cn/=np.linalg.norm(Cn,axis=1,keepdims=True); off=((vs[ii]*wq[...,None]).sum(1)-C); C=C+Cn*(off*Cn).sum(1,keepdims=True)
    Tn=np.gradient(C,axis=0); Tn/=np.linalg.norm(Tn,axis=1,keepdims=True); W_=np.interp(s,np.linspace(0,1,len(w)),w) if np.ndim(w) else np.full(120,w)
    ct=cKDTree(C); cand=np.unique(np.concatenate([np.array(x,dtype=int) for x in tree.query_ball_point(C,W_.max()*1.6+.012)])) if True else None
    if not len(cand): continue
    p=tp[cand]; dist,k=ct.query(p); q=p-C[k]; al=(q*Tn[k]).sum(1); Ln=np.linalg.norm(np.diff(C,axis=0),axis=1).sum(); t=np.clip(s[k]+al/Ln,-.2,1.2); q=q-Tn[k]*al[:,None]; nn=Cn[k]; hgt=(q*nn).sum(1); lat=np.cross(nn,Tn[k]); d=(q*lat).sum(1); d=np.sign(d)*np.hypot(d,np.minimum(0,hgt+.5*np.abs(d))*.6)
    good=((tn[cand]*nn).sum(1)>-.15); e0,e1=ends; tap=np.sqrt(np.clip(t/max(e0,1e-3),0,1))*np.sqrt(np.clip((1-t)/max(e1,1e-3),0,1)); tap=np.where((t<0)|(t>1),0,tap); ww_=np.maximum(W_[k]*(.45+.55*tap),1e-4); x=np.abs(d)/ww_
    hh=h*tap**.5*np.clip(1-x**2,0,1)**sharp*good
    fib=np.sin(d/ww_*W_.max()/.0021+rng.random()*6+1.3*np.sin(t*5+d*90))*.6+np.sin(d/ww_*W_.max()/.0009+2*np.sin(t*9))*.4
    if g==0: bare+=1
    gi=g or bare; GH[gi][cand]=np.maximum(GH[gi][cand],hh)
    b=best[cand]; up=hh>b; second[cand]=np.where(up,b,np.maximum(second[cand],np.where(mid[cand]!=mi+1,hh,0))); best[cand]=np.where(up,hh,b); gid[cand]=np.where(up,g,gid[cand]); mid[cand]=np.where(up,mi+1,mid[cand]); stri[cand]=np.where(up,fib,stri[cand])
gap=np.clip((best-second)/.16,0,1)              # 0 on the line where two bellies meet
top2=np.partition(GH,-2,axis=0)[-2:]; gg=np.clip((top2[1]-top2[0])/.16,0,1)
raw=best*(.72+.28*np.sqrt(gap))*(.62+.38*np.sqrt(gg))+.045*stri*np.clip(best*1.4,0,1)*gap
raw=np.log(np.exp(raw*9)+np.exp(.46*9))/9-.10*(1-gg)*np.clip(best*3,0,1) # bare skin sits between the bellies, not far below them
gid[best<.10]=0; hand=np.clip((tl[:,5]+tl[:,6]+tl[:,7]-.2)/.5,0,1); gid[hand>.35]=0; raw=raw*(1-hand)+.46*hand
def img(v,fill=0):
    a=np.full((TEX,TEX),fill,'f4'); a[cov]=v; i=distance_transform_edt(~cov,return_distances=False,return_indices=True); return a[i[0],i[1]]
hm=img(raw); hm=gaussian_filter(hm,TEX/2048*1.5)
cav=np.clip(1+(hm-gaussian_filter(hm,TEX/2048*10))*2.1,0,1.25)   # darker in the grooves, lighter on the crests
Image.fromarray((np.clip(hm/1.15,0,1)*255).astype('u1')).save(OUT+'/relief_h.png'); 
rgb=np.stack([np.clip(hm/1.15,0,1),np.clip(cav/1.25,0,1),np.zeros_like(hm)],2)
Image.fromarray(np.concatenate([(rgb[...,0]*255).astype('u1'),np.array(Image.fromarray((rgb[...,1]*255).astype('u1')).resize((TEX,TEX//2)))],0)).save(OUT+'/relief.webp',quality=72,method=6)
g=np.zeros((TEX,TEX),'u1'); g[cov]=gid; i=distance_transform_edt(~cov,return_distances=False,return_indices=True); g=g[i[0],i[1]]
# clean outlines: close the thin gaps between strands of one muscle and smooth the edges
sc_=TEX/2048; score=np.full(g.shape,.5,'f4'); out=np.zeros_like(g)
yy,xx=np.mgrid[-9:10,-9:10]*1.; ball=np.hypot(xx,yy)<=9*sc_
from scipy.ndimage import binary_dilation, binary_erosion
for k in range(1,18):
    m_=g==k
    if not m_.any(): continue
    c_=binary_erosion(binary_dilation(m_,ball),ball)&((g==0)|m_); b_=gaussian_filter(c_.astype('f4'),3.2*sc_); u_=b_>score; out[u_]=k; score[u_]=b_[u_]
g=out
Image.fromarray(g[::2,::2]*14).save(OUT+'/muscles.png',optimize=True)
import os; os.remove(OUT+'/relief_h.png'); print({f:os.path.getsize(OUT+'/'+f)//1024 for f in('body.bin','relief.webp','muscles.png')},'KB')
