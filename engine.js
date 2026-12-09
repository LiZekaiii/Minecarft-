/* Map colors use the flat-map shade (220/255), not carpet texture colors. */
const PALETTE = [
 ['white','白色',[255,255,255]],['orange','橙色',[216,127,51]],['magenta','品红',[178,76,216]],['light_blue','淡蓝',[102,153,216]],['yellow','黄色',[229,229,51]],['lime','黄绿',[127,204,25]],['pink','粉色',[242,127,165]],['gray','灰色',[76,76,76]],['light_gray','淡灰',[153,153,153]],['cyan','青色',[76,127,153]],['purple','紫色',[127,63,178]],['blue','蓝色',[51,76,178]],['brown','棕色',[102,76,51]],['green','绿色',[102,127,51]],['red','红色',[153,51,51]],['black','黑色',[25,25,25]]
].map(([id,name,rgb])=>({id,name,rgb:rgb.map(v=>Math.floor(v*220/255))}));
function processImage(data,w,h,s,palette){
 // Edge-preserving bilateral filtering before grading and intentional grain.
 const denoise=Math.max(0,Math.min(100,Number(s.denoise)||0));
 if(denoise>0){
  const amount=denoise/100,sigma=8+denoise*.45,weights=new Float32Array(195076),neighbors=[];
  for(let i=0;i<weights.length;i++)weights[i]=Math.exp(-i/(6*sigma*sigma));
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)neighbors.push([dx,dy,Math.exp(-(dx*dx+dy*dy)/4.5)]);
  const filtered=new Float32Array(data.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];let total=0,rr=0,gg=0,bb=0;
   for(const [dx,dy,spatial]of neighbors){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
    const j=(yy*w+xx)*4,dr=data[j]-r,dg=data[j+1]-g,db=data[j+2]-b;
    const weight=spatial*weights[Math.min(195075,Math.round(dr*dr+dg*dg+db*db))];total+=weight;rr+=data[j]*weight;gg+=data[j+1]*weight;bb+=data[j+2]*weight;
   }
   filtered[i]=r+(rr/total-r)*amount;filtered[i+1]=g+(gg/total-g)*amount;filtered[i+2]=b+(bb/total-b)*amount;filtered[i+3]=data[i+3];
  }
  data=filtered;
 }
 const clamp=v=>Math.max(0,Math.min(255,v));
 const a=new Float32Array(w*h*3), adjusted=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){
  let r=data[i*4],g=data[i*4+1],b=data[i*4+2];
  r+=s.temperature*.45+s.tint*.18;g-=s.tint*.30;b-=s.temperature*.45;
  let lum=(r*.2126+g*.7152+b*.0722)/255;
  let shadows=Math.pow(1-lum,2), highlights=lum*lum;
  let lift=s.shadows*shadows*.8+s.highlights*highlights*.8+s.whites*Math.pow(lum,4)*.7+s.blacks*Math.pow(1-lum,4)*.7;
  let sat=(1+s.saturation/100)*(1+s.vibrance/100*(1-(Math.max(r,g,b)-Math.min(r,g,b))/255));
  const l=lum*255, gain=Math.pow(2,s.exposure), contrast=Math.pow(2,s.contrast/100);
  let x=i%w,y=Math.floor(i/w), d=Math.pow((x/w-.5)*2,2)+Math.pow((y/h-.5)*2,2);
  let noise=((Math.sin(i*12.9898+78.233)*43758.5453)%1); noise=noise-Math.floor(noise)-.5;
  [r,g,b].forEach((v,c)=>{v=l+(v-l)*sat;v=(v+lift)*gain;v=(v-128)*contrast+128;v=(v-128)*(1+s.dehaze/180)+128-s.dehaze*.18;v*=1-s.vignette/100*d*.45;v+=noise*s.grain*.65;a[i*3+c]=clamp(v);});
 }
 // A separable local mean supplies texture and clarity at two spatial scales.
 function blur(src,r){let tmp=new Float32Array(src.length),out=new Float32Array(src.length);
  for(let y=0;y<h;y++)for(let c=0;c<3;c++){let sum=0;for(let j=-r;j<=r;j++)sum+=src[(y*w+Math.max(0,Math.min(w-1,j)))*3+c];for(let x=0;x<w;x++){tmp[(y*w+x)*3+c]=sum/(2*r+1);sum+=src[(y*w+Math.min(w-1,x+r+1))*3+c]-src[(y*w+Math.max(0,x-r))*3+c];}}
  for(let x=0;x<w;x++)for(let c=0;c<3;c++){let sum=0;for(let j=-r;j<=r;j++)sum+=tmp[(Math.max(0,Math.min(h-1,j))*w+x)*3+c];for(let y=0;y<h;y++){out[(y*w+x)*3+c]=sum/(2*r+1);sum+=tmp[(Math.min(h-1,y+r+1)*w+x)*3+c]-tmp[(Math.max(0,y-r)*w+x)*3+c];}}return out;}
 if(s.texture||s.clarity){let fine=s.texture?blur(a,1):null,coarse=s.clarity?blur(a,5):null;for(let i=0;i<a.length;i++)a[i]=clamp(a[i]+(fine?(a[i]-fine[i])*s.texture/80:0)+(coarse?(a[i]-coarse[i])*s.clarity/80:0));}
 for(let i=0;i<w*h;i++){for(let c=0;c<3;c++)adjusted[i*4+c]=a[i*3+c];adjusted[i*4+3]=255;}
 const kernels={fs:[[1,0,7],[-1,1,3],[0,1,5],[1,1,1],16],atkinson:[[1,0,1],[2,0,1],[-1,1,1],[0,1,1],[1,1,1],[0,2,1],8],jjn:[[1,0,7],[2,0,5],[-2,1,3],[-1,1,5],[0,1,7],[1,1,5],[2,1,3],[-2,2,1],[-1,2,3],[0,2,5],[1,2,3],[2,2,1],48],stucki:[[1,0,8],[2,0,4],[-2,1,2],[-1,1,4],[0,1,8],[1,1,4],[2,1,2],[-2,2,1],[-1,2,2],[0,2,4],[1,2,2],[2,2,1],42],burkes:[[1,0,8],[2,0,4],[-2,1,2],[-1,1,4],[0,1,8],[1,1,4],[2,1,2],32],sierra:[[1,0,5],[2,0,3],[-2,1,2],[-1,1,4],[0,1,5],[1,1,4],[2,1,2],[-1,2,2],[0,2,3],[1,2,2],32]};
 // Adaptive FS: compute protection from untouched graded pixels, not propagated error.
 // Constant areas and strong boundaries reject incoming error; mild gradients retain diffusion.
 const adaptive=s.algorithm==='adaptive'&&s.strength>0;
 const protection=adaptive?new Float32Array(w*h):null;
 const neutral=adaptive?new Uint8Array(w*h):null;
 const grayPalette=adaptive?palette.map(p=>Math.max(...p.rgb)-Math.min(...p.rgb)<=2):null;
 if(adaptive){
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,j=i*3,r=a[j],g=a[j+1],b=a[j+2];
   neutral[i]=Math.max(r,g,b)-Math.min(r,g,b)<=12&&grayPalette.some(Boolean)?1:0;
   let localMax=0,edge=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h||(!dx&&!dy))continue;
    const k=(yy*w+xx)*3,dr=a[k]-r,dg=a[k+1]-g,db=a[k+2]-b;
    const distance=Math.sqrt(.299*dr*dr+.587*dg*dg+.114*db*db);
    localMax=Math.max(localMax,distance);if(Math.abs(dx)<=1&&Math.abs(dy)<=1)edge=Math.max(edge,distance);
   }
   const variation=Math.max(0,Math.min(1,(localMax-1.5)/6));
   const edgeProtection=1-Math.max(0,Math.min(1,(edge-12)/18));
   protection[i]=variation*edgeProtection*.9;
  }
 }
 const kernel=kernels[s.algorithm==='adaptive'?'fs':s.algorithm],bayer=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]],indices=new Uint8Array(w*h),out=new Uint8ClampedArray(w*h*4),counts=new Array(16).fill(0);
 for(let y=0;y<h;y++){let dir=s.serpentine&&y%2?-1:1;for(let k=0;k<w;k++){
  const x=dir===1?k:w-1-k,i=y*w+x;let rgb=[a[i*3],a[i*3+1],a[i*3+2]];
  if(s.algorithm==='bayer')rgb=rgb.map(v=>v+(bayer[y%4][x%4]/16-.46875)*80*s.strength/100);
  let best=0,dist=Infinity;palette.forEach((p,j)=>{if(adaptive&&neutral[i]&&!grayPalette[j])return;let d=0;for(let c=0;c<3;c++)d+=(rgb[c]-p.rgb[c])**2*[.299,.587,.114][c];if(d<dist){dist=d;best=j;}});
  indices[i]=best;counts[best]++;for(let c=0;c<3;c++)out[i*4+c]=palette[best].rgb[c];out[i*4+3]=255;
  if(kernel)for(let n=0;n<kernel.length-1;n++){let [dx,dy,weight]=kernel[n],xx=x+dx*dir,yy=y+dy;if(xx<0||xx>=w||yy>=h)continue;const localStrength=adaptive?Math.min(protection[i],protection[yy*w+xx]):1;for(let c=0;c<3;c++)a[(yy*w+xx)*3+c]+=(rgb[c]-palette[best].rgb[c])*weight/kernel[kernel.length-1]*s.strength/100*localStrength;}
 }}return {indices,out,adjusted,counts,w,h};
}
function makeNBT(indices,w,h,name){
 const bytes=[];const u8=v=>bytes.push(v&255),u16=v=>{u8(v>>8);u8(v);},i32=v=>{u8(v>>>24);u8(v>>>16);u8(v>>>8);u8(v);},str=v=>{let b=new TextEncoder().encode(v);u16(b.length);for(const c of b)u8(c);},long=v=>{v=BigInt.asUintN(64,BigInt(v));for(let n=56n;n>=0n;n-=8n)u8(Number(v>>n&255n));},tag=(t,n)=>{u8(t);str(n);},int=(n,v)=>{tag(3,n);i32(v);},text=(n,v)=>{tag(8,n);str(v);},vec=(n,x,y,z)=>{tag(10,n);int('x',x);int('y',y);int('z',z);u8(0);};
 tag(10,'');int('Version',6);int('SubVersion',1);int('MinecraftDataVersion',3465);
 tag(10,'Metadata');text('Name',name);text('Author','织图');text('Description','Flat carpet map art; top = north (-Z). Place on a prepared solid surface.');int('RegionCount',1);int('TotalVolume',w*h);int('TotalBlocks',w*h);vec('EnclosingSize',w,1,h);tag(4,'TimeCreated');long(Date.now());tag(4,'TimeModified');long(Date.now());u8(0);
 tag(10,'Regions');tag(10,'MapArt');vec('Position',0,0,0);vec('Size',w,1,h);
 tag(9,'BlockStatePalette');u8(10);i32(17);text('Name','minecraft:air');u8(0);for(const p of PALETTE){text('Name','minecraft:'+p.id+'_carpet');u8(0);}
 for(const n of ['Entities','TileEntities','PendingBlockTicks','PendingFluidTicks']){tag(9,n);u8(10);i32(0);}
 // Litematica uses a contiguous 5-bit stream, including across 64-bit boundaries.
 const words=new BigUint64Array(Math.ceil(indices.length*5/64));for(let i=0;i<indices.length;i++){let bit=i*5,k=Math.floor(bit/64),shift=bit%64,v=BigInt(indices[i]+1);words[k]|=v<<BigInt(shift);if(shift>59)words[k+1]|=v>>BigInt(64-shift);}
 tag(12,'BlockStates');i32(words.length);for(const v of words)long(v);u8(0);u8(0);u8(0);return new Uint8Array(bytes);
}
globalThis.MapArt={PALETTE,processImage,makeNBT};
