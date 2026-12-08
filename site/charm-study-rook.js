// On the reading-corner table, the maple rook on d1 quietly slides one legal move
// to d7 with a felt-bottomed stop, and much later slides back. Beside the board,
// the pencilled 3x3 rook pad mirrors Conway's 99-graph workbench selection.
const FILES='ABC', RANKS='321';
const PAD_W=.642, PAD_H=.444;
const PRESETS=[['B2'],['A1','B1'],['A1','B2']];

function padNeighbors(selected){
  const list=[];
  for(const r of RANKS)for(const f of FILES){
    const sq=f+r;
    if(selected.includes(sq))continue;
    if(selected.every(p=>p[0]===f||p[1]===r))list.push(sq);
  }
  return list;
}

function drawStaticPad(c,w,h){
  c.fillStyle='#e7dbbf';c.fillRect(0,0,w,h);
  c.strokeStyle='#8c9e8d80';c.lineWidth=.002;
  for(let y=.040;y<h-.020;y+=.021){c.beginPath();c.moveTo(.018,y);c.lineTo(w-.019,y);c.stroke();}
  c.strokeStyle='#8c8772';c.lineWidth=.005;
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(.336,.077+i*.078);c.lineTo(.569,.077+i*.078);c.stroke();
    c.beginPath();c.moveTo(.336+i*.078,.077);c.lineTo(.336+i*.078,.31);c.stroke();
  }
  c.strokeStyle='#a3574d';c.lineWidth=.008;
  c.beginPath();c.moveTo(.375,.27);c.lineTo(.375,.113);c.lineTo(.53,.113);c.stroke();
}

function drawLivePad(c,w,h,selected,neighbors){
  // Orient the sheet upright for a visitor looking across the table from the desk.
  c.save();
  c.translate(w,h);c.rotate(Math.PI);
  c.fillStyle='#e7dbbf';c.fillRect(0,0,w,h);
  c.strokeStyle='#8c9e8d66';c.lineWidth=.002;
  for(let y=.040;y<h-.020;y+=.022){c.beginPath();c.moveTo(.020,y);c.lineTo(w-.020,y);c.stroke();}

  // Graphite margin notes checked against /projects/conway-99/.
  // Draw text in canvas pixels so browsers do not clamp tiny world-unit font sizes.
  c.save();
  const cw=c.canvas.width, ch=c.canvas.height;
  c.setTransform(-1,0,0,-1,cw,ch);
  c.fillStyle='#443e36';c.textAlign='left';c.textBaseline='alphabetic';
  c.font='600 '+Math.round(ch*.104)+'px Georgia, serif';
  c.fillText('(99, 14, 1, 2)',cw*.042,ch*.31);
  c.font='italic '+Math.round(ch*.108)+'px Georgia, serif';
  c.fillText('\u2264 120  3\u00d73',cw*.046,ch*.55);
  c.fillStyle='#524b41';
  c.font='italic '+Math.round(ch*.092)+'px Georgia, serif';
  c.fillText('open?',cw*.048,ch*.76);
  c.restore();
  c.strokeStyle='#443e3666';c.lineWidth=.0045;
  c.beginPath();c.moveTo(.028,.162);c.lineTo(.296,.162);c.stroke();

  // 3x3 rook grid on the right half of the pad.
  const gx=.338, gy=.078, cell=.084, span=cell*3;
  c.strokeStyle='#5a5549';c.lineWidth=.0055;
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(gx,gy+i*cell);c.lineTo(gx+span,gy+i*cell);c.stroke();
    c.beginPath();c.moveTo(gx+i*cell,gy);c.lineTo(gx+i*cell,gy+span);c.stroke();
  }
  const center=sq=>[gx+(FILES.indexOf(sq[0])+.5)*cell,gy+(RANKS.indexOf(sq[1])+.5)*cell];

  // Rook lines and shared-neighbor marks.
  c.strokeStyle='#a3574d';c.lineCap='round';
  if(selected.length===1){
    const [cx,cy]=center(selected[0]);
    c.lineWidth=.010;
    c.beginPath();
    c.moveTo(gx+cell*.3,cy);c.lineTo(gx+span-cell*.3,cy);
    c.moveTo(cx,gy+cell*.3);c.lineTo(cx,gy+span-cell*.3);
    c.stroke();
  }else if(selected.length===2){
    c.lineWidth=.0085;
    for(const a of selected){
      const [ax,ay]=center(a);
      for(const b of neighbors){
        const [bx,by]=center(b);
        c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);c.stroke();
      }
    }
  }
  for(const sq of neighbors){
    const [cx,cy]=center(sq);
    c.strokeStyle=selected.length>1?'#6a4a78':'#6e655a';
    c.lineWidth=selected.length>1?.011:.0075;
    c.beginPath();c.arc(cx,cy,selected.length>1?.026:.019,0,Math.PI*2);c.stroke();
  }
  c.fillStyle='#a3574d';
  for(const sq of selected){
    const [cx,cy]=center(sq);
    c.beginPath();c.arc(cx,cy,.021,0,Math.PI*2);c.fill();
  }
  c.restore();
}

export default function studyRookCharm(desk){
  const {T,model}=desk;
  const rook=model.details.get('study-rook');
  const chess=model.targets.get('study-chess')?.root;
  if(!rook||!chess)return {};

  const homeX=rook.position.x, homeY=rook.position.y, homeZ=rook.position.z;
  // d1 -> d7: six squares along the open d-file, classic rook on the seventh.
  const targetZ=(4.5-7)*.162, targetYaw=.05;
  const duration=.92;
  let atTarget=false, movedOnce=false, returnAfter=0, anim=null;
  const probe=new T.Vector3();

  function boardInView(){
    chess.getWorldPosition(probe).applyMatrix4(desk.camera.matrixWorldInverse);
    if(probe.z>-.5)return false;
    probe.applyMatrix4(desk.camera.projectionMatrix);
    return Math.abs(probe.x)<1.05 && Math.abs(probe.y)<1.05;
  }

  function placeRook(target){
    atTarget=target;
    rook.position.set(homeX,homeY,target?targetZ:homeZ);
    rook.rotation.set(0,target?targetYaw:0,0);
  }

  function startSlide(target,now){
    if(desk.reduced()){
      anim=null;
      placeRook(target);
      desk.shadows();
      desk.redraw();
      return;
    }
    atTarget=target;
    anim={
      start:now,
      fromZ:rook.position.z,
      toZ:target?targetZ:homeZ,
      fromYaw:rook.rotation.y,
      toYaw:target?targetYaw:0,
    };
    desk.redraw();
  }

  // Only fire while someone is actually looking at the reading-corner table.
  desk.every(12000,22000,()=>{
    if(anim||desk.reduced()||!boardInView())return;
    const now=performance.now();
    if(!atTarget){
      if(movedOnce)return;
      movedOnce=true;
      startSlide(true,now);
      returnAfter=now+75000+Math.random()*45000;
    }else if(now>=returnAfter){
      startSlide(false,now);
    }
  });

  // Wire the pencilled 3x3 rook pad beside the board to #rook-board.
  const padMesh=model.details.get('study-rook-pad')?.children[0];
  const padTexture=padMesh?.material?.map;
  const padCanvas=padTexture?.image;
  const rookBoard=document.querySelector('#rook-board');
  let presetIndex=0;

  function repaintPad(paint){
    if(!padCanvas?.getContext)return;
    const ctx=padCanvas.getContext('2d');
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,padCanvas.width,padCanvas.height);
    ctx.scale(padCanvas.width/PAD_W,padCanvas.height/PAD_H);
    paint(ctx,PAD_W,PAD_H);
    ctx.restore();
    padTexture.needsUpdate=true;
  }

  function syncPadFromBoard(){
    let selected=PRESETS[0], neighbors=padNeighbors(selected);
    if(rookBoard){
      const buttons=[...rookBoard.children];
      const picked=buttons.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent);
      if(picked.length){
        selected=picked;
        neighbors=buttons.filter(b=>b.classList.contains('neighbor')).map(b=>b.textContent);
      }
    }
    repaintPad((c,w,h)=>drawLivePad(c,w,h,selected,neighbors));
  }

  const onRookChange=()=>{syncPadFromBoard();desk.redraw();};
  if(padCanvas){
    syncPadFromBoard();
    rookBoard?.addEventListener('rook-change',onRookChange);
  }

  return {
    frame(time){
      if(!anim)return false;
      const u=Math.min(1,Math.max(0,(time-anim.start)/1000/duration));
      const {fromZ,toZ,fromYaw,toYaw}=anim;
      const dir=Math.sign(toZ-fromZ)||1;
      if(u>=1){
        anim=null;
        rook.position.set(homeX,homeY,toZ);
        rook.rotation.set(0,toYaw,0);
        desk.shadows();
        return false;
      }
      // Quintic breakaway and glide, then a small felt-base inertia overshoot and settle.
      const s=Math.min(1,u/.74);
      const base=s*s*s*(s*(s*6-15)+10);
      const stop=u<=.56?0:(u-.56)/.44;
      const over=stop?Math.sin(stop*Math.PI)*(1-stop)*.048:0;
      rook.position.set(homeX,homeY+(u<.74?Math.sin(u/.74*Math.PI)*.0045:0),fromZ+(toZ-fromZ)*(base+over));
      const lean=u<.28?-Math.sin(u/.28*Math.PI)*.042:0;
      const brake=Math.max(0,(u-.62)/.38);
      const nod=brake?Math.sin(brake*Math.PI*2.2)*Math.exp(-brake*3.4)*(1-brake)*.13:0;
      rook.rotation.set(dir*(lean+nod),fromYaw+(toYaw-fromYaw)*base+Math.sin(u*Math.PI)*dir*.07,0);
      return true;
    },
    tap(part){
      if(part==='study-rook'){
        const now=performance.now();
        const next=!atTarget;
        startSlide(next,now);
        if(next)returnAfter=now+90000;
        return true;
      }
      if(part==='study-rook-pad'&&padCanvas){
        presetIndex=(presetIndex+1)%PRESETS.length;
        const selected=PRESETS[presetIndex];
        repaintPad((c,w,h)=>drawLivePad(c,w,h,selected,padNeighbors(selected)));
        desk.redraw();
        return true;
      }
      return false;
    },
    dispose(){
      anim=null;
      rookBoard?.removeEventListener('rook-change',onRookChange);
      placeRook(false);
      if(padCanvas)repaintPad(drawStaticPad);
      desk.shadows();
    },
  };
}
