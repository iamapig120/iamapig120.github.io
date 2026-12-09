'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('preview'), ctx = canvas.getContext('2d');
  const state = {image:null, score:8, badgeSize:35, zoom:1, x:0, y:0, corner:'left', exportUrl:null, loadId:0};
  const words = ['不推荐','很差','较差','欠佳','平庸','中规中矩','尚可','不错','出色','惊艳','杰作'];
  const N = 1080;
  const pointers = new Map();
  const clampZoom = zoom => Math.max(1, Math.min(3, zoom));
  function bounds(image = state.image, zoom = state.zoom) {
    if (!image) return {w:N,h:N,bx:0,by:0};
    const scale = Math.max(N/image.width,N/image.height)*zoom;
    const w = image.width*scale, h = image.height*scale;
    return {w,h,bx:(w-N)/2,by:(h-N)/2};
  }
  function clampPosition() { const b=bounds(); state.x=Math.min(b.bx,Math.max(-b.bx,state.x));state.y=Math.min(b.by,Math.max(-b.by,state.y)); }
  function demo() {
    const bg=ctx.createLinearGradient(0,0,N,N);bg.addColorStop(0,'#36493d');bg.addColorStop(.45,'#222e29');bg.addColorStop(1,'#121e1b');ctx.fillStyle=bg;ctx.fillRect(0,0,N,N);
    ctx.save();ctx.translate(745,530);ctx.rotate(-.36);
    for(let i=12;i>=0;i--){ctx.beginPath();ctx.ellipse(0,0,215+i*12,350+i*17,0,0,Math.PI*2);ctx.lineWidth=i===0?4:1;ctx.strokeStyle=i===0?'#9aa992':'rgba(167,192,157,.2)';ctx.stroke();}
    const orb=ctx.createRadialGradient(-80,-100,5,0,0,265);orb.addColorStop(0,'#a7b390');orb.addColorStop(.42,'#637d60');orb.addColorStop(.74,'#314e3b');orb.addColorStop(1,'#162c23');ctx.fillStyle=orb;ctx.beginPath();ctx.ellipse(0,0,174,300,0,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.strokeStyle='rgba(213,225,197,.14)';ctx.lineWidth=1;for(let i=0;i<12;i++){ctx.beginPath();ctx.moveTo(0,700+i*40);ctx.lineTo(N,510+i*40);ctx.stroke();}
  }
  function drawBadge(target) {
    // A regular pointy-top hexagon, centered vertically in the full cover.
    const w=N*state.badgeSize/100, radius=w/Math.sqrt(3), cy=N/2;
    const cx=state.corner==='left'?64+w/2:N-64-w/2;
    target.save();
    target.beginPath();
    for(let i=0;i<6;i++){
      const angle=-Math.PI/2+i*Math.PI/3;
      const x=cx+radius*Math.cos(angle), y=cy+radius*Math.sin(angle);
      if(i===0)target.moveTo(x,y);else target.lineTo(x,y);
    }
    target.closePath();target.fillStyle='#e63b2e';target.fill();
    target.fillStyle='#fff';target.textAlign='left';target.textBaseline='alphabetic';
    const label=String(state.score), maxWidth=w*.75;
    let fontSize=w*180/280;
    target.font=`900 ${fontSize}px Arial,sans-serif`;
    let metrics=target.measureText(label);
    const inkWidth=metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight;
    if(inkWidth>maxWidth){
      fontSize*=maxWidth/inkWidth;
      target.font=`900 ${fontSize}px Arial,sans-serif`;
      metrics=target.measureText(label);
    }
    // Center the visible numeral, not the font's advance width or line box.
    const tx=cx+(metrics.actualBoundingBoxLeft-metrics.actualBoundingBoxRight)/2;
    const ty=cy+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    target.fillText(label,tx,ty);
    target.restore();
  }
  function render() {
    ctx.clearRect(0,0,N,N);ctx.fillStyle='#fff';ctx.fillRect(0,0,N,N);
    if(state.image){const b=bounds();ctx.drawImage(state.image,(N-b.w)/2+state.x,(N-b.h)/2+state.y,b.w,b.h);}else demo();
    drawBadge(ctx);
  }
  function paintRange(input) {input.style.setProperty('--fill',`${(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min))*100}%`);}
  function setError(message='') {$('error').textContent=message;$('error').hidden=!message;}
  function clearExport() {if(state.exportUrl) URL.revokeObjectURL(state.exportUrl);state.exportUrl=null;$('fallbackLink').hidden=true;$('fallbackLink').removeAttribute('href');$('exportStatus').textContent='';}
  function syncZoom() {
    const percent = Math.round(state.zoom*100);
    $('zoom').value=String(percent);$('zoomValue').value=`${percent}%`;paintRange($('zoom'));
  }
  function clearGesture() {
    const ids=[...pointers.keys()];pointers.clear();canvas.classList.remove('dragging');
    for(const id of ids)if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  }
  function resetCrop() {clearGesture();state.zoom=1;state.x=0;state.y=0;clampPosition();syncZoom();render();}
  function updateImageUI() {const ready=!!state.image;$('emptyOverlay').hidden=true;canvas.classList.toggle('has-image',ready);$('exportButton').disabled=!ready;$('zoom').disabled=!ready;$('resetButton').disabled=!ready;$('clearButton').hidden=!ready;$('uploadLabel').textContent=ready?'替换图片':'点击上传图片';$('previewHint').textContent=ready?'单指拖动 · 双指缩放':'示意封面 · 上传后单指拖动、双指缩放';}
  async function loadFile(file) {
    if(!file) return;
    const id=++state.loadId;setError();clearExport();
    if(!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.name)){setError('请选择图片文件（例如 JPG、PNG 或 WebP）。');return;}
    if(file.size>30*1024*1024){setError('图片超过 30 MB，请先缩小图片后重试。');return;}
    const url=URL.createObjectURL(file);let decoded;
    try {
      decoded=new Image();decoded.decoding='async';decoded.src=url;await decoded.decode();
      if(id!==state.loadId)return;
      const width=decoded.naturalWidth,height=decoded.naturalHeight;
      if(!width||!height||width*height>80000000||Math.max(width,height)>32768)throw new Error('oversized');
      // Keep an orientation-correct, bounded working image; release original decode promptly.
      const ratio=Math.min(1,4096/Math.max(width,height));
      const working=document.createElement('canvas');working.width=Math.max(1,Math.round(width*ratio));working.height=Math.max(1,Math.round(height*ratio));
      const context=working.getContext('2d');if(!context)throw new Error('decode');
      context.drawImage(decoded,0,0,working.width,working.height);
      if(state.image){state.image.width=1;state.image.height=1;}
      state.image=working;$('fileInfo').textContent=`${file.name} · ${width} × ${height}`;
      updateImageUI();resetCrop();
    }catch(error){if(id===state.loadId)setError(error.message==='oversized'?'图片像素过大，请将图片缩小到 8000 × 8000 以内后重试。':'无法读取这张图片，请尝试 JPG、PNG 或 WebP 格式。');}
    finally{URL.revokeObjectURL(url);if(decoded)decoded.src='';$('fileInput').value='';}
  }
  $('uploadButton').addEventListener('click',()=>$('fileInput').click());
  $('fileInput').addEventListener('change',e=>loadFile(e.target.files[0]));
  $('clearButton').addEventListener('click',()=>{state.loadId++;if(state.image){state.image.width=1;state.image.height=1;}state.image=null;clearExport();setError();$('fileInfo').textContent='上传后可单指拖动、双指缩放';updateImageUI();resetCrop();});
  $('score').addEventListener('input',e=>{state.score=Math.max(0,Math.min(10,Math.round(Number(e.target.value))));$('scoreValue').value=state.score;$('scoreWord').textContent=words[state.score];paintRange(e.target);clearExport();render();});
  $('badgeSize').addEventListener('input',e=>{state.badgeSize=Math.max(18,Math.min(40,Math.round(Number(e.target.value))));e.target.value=String(state.badgeSize);$('badgeSizeValue').value=`${state.badgeSize}%`;paintRange(e.target);clearExport();render();});
  $('zoom').addEventListener('input',e=>{clearGesture();const previous=state.zoom;state.zoom=clampZoom(Number(e.target.value)/100);state.x*=state.zoom/previous;state.y*=state.zoom/previous;clampPosition();syncZoom();clearExport();render();});
  $('resetButton').addEventListener('click',()=>{clearExport();resetCrop();});
  document.querySelectorAll('[data-corner]').forEach(button=>button.addEventListener('click',()=>{state.corner=button.dataset.corner;document.querySelectorAll('[data-corner]').forEach(b=>{const active=b===button;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});clearExport();render();}));
  function canvasPoint(event) {
    const rect=canvas.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*N/rect.width-N/2,
      y:(event.clientY-rect.top)*N/rect.height-N/2};
  }
  function pinch(points) {
    const [a,b]=points;
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  canvas.addEventListener('pointerdown',e=>{
    // Keep the original pair stable; an extra finger cannot replace either one.
    if(!state.image||pointers.has(e.pointerId)||pointers.size>=2||
      (e.pointerType==='mouse'&&e.button!==0))return;
    pointers.set(e.pointerId,canvasPoint(e));
    canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');clearExport();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!state.image||!pointers.has(e.pointerId))return;
    const previous=[...pointers.values()], point=canvasPoint(e);
    const oldPoint=pointers.get(e.pointerId);pointers.set(e.pointerId,point);
    if(pointers.size===1){
      state.x+=point.x-oldPoint.x;state.y+=point.y-oldPoint.y;
    }else{
      const before=pinch(previous),after=pinch([...pointers.values()]);
      const oldZoom=state.zoom;
      // Coincident fingers translate only until a usable distance is available.
      state.zoom=clampZoom(before.distance>0.001?oldZoom*after.distance/before.distance:oldZoom);
      const ratio=state.zoom/oldZoom;
      // Preserve the image point under the moving two-finger midpoint.
      state.x=after.x-(before.x-state.x)*ratio;
      state.y=after.y-(before.y-state.y)*ratio;
    }
    clampPosition();syncZoom();clearExport();render();
  });
  const stopGesture=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    // The remaining pointer already holds its latest location: no 2 → 1 jump.
    if(!pointers.size)canvas.classList.remove('dragging');
    clampPosition();
  };
  canvas.addEventListener('pointerup',stopGesture);
  canvas.addEventListener('pointercancel',stopGesture);
  canvas.addEventListener('lostpointercapture',stopGesture);
  const zone=$('dropZone');let dragDepth=0;
  zone.addEventListener('dragenter',e=>{e.preventDefault();dragDepth++;zone.classList.add('is-dragover');});
  zone.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';});
  zone.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;zone.classList.remove('is-dragover');}});
  zone.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;zone.classList.remove('is-dragover');loadFile(e.dataTransfer.files[0]);});
  $('exportButton').addEventListener('click',()=>{
    if(!state.image)return;setError();$('exportButton').disabled=true;
    canvas.toBlob(blob=>{
      $('exportButton').disabled=!state.image;
      if(!blob){setError('导出失败，请重试。');return;}
      clearExport();state.exportUrl=URL.createObjectURL(blob);
      const name=`review-cover-${state.score}-1080.png`;
      const anchor=document.createElement('a');anchor.href=state.exportUrl;anchor.download=name;document.body.appendChild(anchor);anchor.click();anchor.remove();
      $('fallbackLink').href=state.exportUrl;$('fallbackLink').hidden=false;$('exportStatus').textContent='封面已生成。若未自动下载，可打开图片保存。';
    },'image/png');
  });
  window.addEventListener('pagehide',()=>{clearGesture();if(state.exportUrl)URL.revokeObjectURL(state.exportUrl);});
  paintRange($('score'));paintRange($('zoom'));paintRange($('badgeSize'));render();
})();
