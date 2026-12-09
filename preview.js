/* View-only interaction state. Export pixels never pass through these canvases. */
globalThis.Preview = (() => {
  const stage=$('mainStage'),wrap=$('canvasWrap'),overlay=$('regionOverlay');
  const panel=$('detailPanel'),detail=$('detailCanvas'),detailStage=$('detailStage');
  const clean=document.createElement('canvas');
  let frame=null,sourceFrame=null,region=null,selecting=false,gesture=null,scale=1,manualScale=1,waiting=false;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const point=e=>{const r=canvas.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};};
  function rectangle(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};}
  function setMode(value){selecting=value;stage.style.cursor=picking||value?'crosshair':'grab';$('selectRegion').setAttribute('aria-pressed',String(value));$('previewHint').textContent=value?'在图片上拖出矩形区域；松开后查看放大细节。按 Esc 取消框选。':'滚轮缩放，拖动平移；点击“框选细节”后在图片上拖出选区。仅改变预览，不影响导出。';}
  function showOverlay(box=region){overlay.hidden=!box;if(!box)return;Object.assign(overlay.style,{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'});}
  function sizing(){if(!frame)return;const w=frame.fullW,h=frame.fullH;
    scale=$('zoom').value==='fit'?Math.max(.01,Math.min((stage.clientWidth-32)/w,(stage.clientHeight-32)/h)):$('zoom').value==='custom'?manualScale:Number($('zoom').value);
    const width=Math.max(1,Math.floor(w*scale)),height=Math.max(1,Math.floor(h*scale));
    wrap.style.width=canvas.style.width=width+'px';wrap.style.height=canvas.style.height=height+'px';
    $('zoom').querySelector('[value=custom]').textContent=Math.round(scale*100)+'%';
  }
  function detailDraw(){if(!frame||!region)return;
    const x=clamp(Math.floor(region.x*frame.w+1e-7),0,frame.w-1),y=clamp(Math.floor(region.y*frame.h+1e-7),0,frame.h-1);
    const w=Math.max(1,Math.min(frame.w,Math.ceil((region.x+region.w)*frame.w-1e-7))-x),h=Math.max(1,Math.min(frame.h,Math.ceil((region.y+region.h)*frame.h-1e-7))-y);
    detail.width=w;detail.height=h;detail.getContext('2d').drawImage(clean,x,y,w,h,0,0,w,h);
    const fullWidth=Math.max(1,Math.ceil((region.x+region.w)*frame.fullW-1e-7)-Math.floor(region.x*frame.fullW+1e-7)),fullHeight=Math.max(1,Math.ceil((region.y+region.h)*frame.fullH-1e-7)-Math.floor(region.y*frame.fullH+1e-7));
    const z=$('detailZoom').value==='fit'?Math.max(.01,Math.min((detailStage.clientWidth-16)/fullWidth,(detailStage.clientHeight-16)/fullHeight)):Number($('detailZoom').value);
    detail.style.width=Math.max(1,Math.floor(fullWidth*z))+'px';detail.style.height=Math.max(1,Math.floor(fullHeight*z))+'px';
    $('detailInfo').textContent=`${fullWidth} × ${fullHeight} 方块 · 左上角 (${Math.floor(region.x*frame.fullW+1e-7)}, ${Math.floor(region.y*frame.fullH+1e-7)}) · ${waiting?'正在更新':frame.quick?'快速预览，等待完整精度':'完整精度'}`;
  }
  function render(next,src){if(next!==frame)waiting=false;frame=next;sourceFrame=src;
    const data=$('view').value==='original'?src.data:next[$('view').value];
    clean.width=canvas.width=next.w;clean.height=canvas.height=next.h;
    clean.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data),next.w,next.h),0,0);ctx.drawImage(clean,0,0);
    if($('grid').checked){ctx.strokeStyle='#ffffff99';ctx.lineWidth=1;for(let x=128;x<next.fullW;x+=128){const xx=x/next.fullW*next.w;ctx.beginPath();ctx.moveTo(xx,0);ctx.lineTo(xx,next.h);ctx.stroke();}for(let y=128;y<next.fullH;y+=128){const yy=y/next.fullH*next.h;ctx.beginPath();ctx.moveTo(0,yy);ctx.lineTo(next.w,yy);ctx.stroke();}}
    sizing();showOverlay();detailDraw();
  }
  function zoomTo(value,anchor){if(!frame)return;const sr=stage.getBoundingClientRect(),cr=canvas.getBoundingClientRect();const ax=anchor?.x??sr.left+stage.clientWidth/2,ay=anchor?.y??sr.top+stage.clientHeight/2;
    const nx=clamp((ax-cr.left)/cr.width,0,1),ny=clamp((ay-cr.top)/cr.height,0,1);
    if(!Number.isFinite(value))value=scale;manualScale=clamp(value,.05,32);$('zoom').value='custom';sizing();
    const after=canvas.getBoundingClientRect();stage.scrollLeft+=after.left+nx*after.width-ax;stage.scrollTop+=after.top+ny*after.height-ay;
  }
  $('zoomIn').onclick=()=>zoomTo(scale*1.25);$('zoomOut').onclick=()=>zoomTo(scale/1.25);
  $('zoomFit').onclick=()=>{$('zoom').value='fit';sizing();stage.scrollLeft=stage.scrollTop=0;};
  $('zoom').onchange=()=>{if($('zoom').value==='fit'){$('zoomFit').click();}else zoomTo(Number($('zoom').value));};
  stage.addEventListener('wheel',e=>{if(!frame)return;e.preventDefault();zoomTo(scale*Math.exp(-clamp(e.deltaY,-200,200)*.002),{x:e.clientX,y:e.clientY});},{passive:false});
  $('selectRegion').onclick=()=>{if(!frame){$('status').textContent='请先上传图片，再框选细节';return;}cancelPicker();setMode(!selecting);};
  $('detailZoom').onchange=()=>{detailDraw();detailStage.scrollLeft=detailStage.scrollTop=0;};
  $('closeDetail').onclick=()=>{region=null;panel.hidden=true;setMode(false);showOverlay();sizing();};
  stage.addEventListener('pointerdown',e=>{if(!frame||picking||e.button!==0)return;
    if(selecting&&e.target!==canvas)return;e.preventDefault();stage.setPointerCapture(e.pointerId);
    gesture=selecting?{type:'select',start:point(e),previous:region}:{type:'pan',x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};
    if(gesture.type==='pan')stage.style.cursor='grabbing';
  });
  stage.addEventListener('pointermove',e=>{if(!gesture)return;if(gesture.type==='select')showOverlay(rectangle(gesture.start,point(e)));else{stage.scrollLeft=gesture.left+gesture.x-e.clientX;stage.scrollTop=gesture.top+gesture.y-e.clientY;}});
  function end(e,cancel=false){if(!gesture)return;const g=gesture;gesture=null;if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
    if(g.type==='select'&&!cancel){const b=rectangle(g.start,point(e));const x=clamp(Math.floor(b.x*frame.fullW),0,frame.fullW-1),y=clamp(Math.floor(b.y*frame.fullH),0,frame.fullH-1);
      const right=clamp(Math.ceil((b.x+b.w)*frame.fullW),x+1,frame.fullW),bottom=clamp(Math.ceil((b.y+b.h)*frame.fullH),y+1,frame.fullH);
      region={x:x/frame.fullW,y:y/frame.fullH,w:(right-x)/frame.fullW,h:(bottom-y)/frame.fullH};panel.hidden=false;setMode(false);sizing();showOverlay();detailDraw();if(frame.quick)schedule();
    }else{setMode(selecting);showOverlay();}
  }
  stage.addEventListener('pointerup',e=>end(e));stage.addEventListener('pointercancel',e=>end(e,true));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(picking)cancelPicker('已取消取色');gesture=null;setMode(false);showOverlay();}});
  let resizeQueued=false;new ResizeObserver(()=>{if(resizeQueued)return;resizeQueued=true;requestAnimationFrame(()=>{resizeQueued=false;sizing();detailDraw();});}).observe($('previewArea'));
  return {render,syncInteraction:()=>setMode(selecting),hasRegion:()=>!!region,pending:()=>{waiting=true;detailDraw();},cancelSelect:()=>{gesture=null;setMode(false);showOverlay();},reset:()=>{region=null;frame=null;gesture=null;panel.hidden=true;showOverlay();setMode(false);$('zoom').value='fit';},};
})();
