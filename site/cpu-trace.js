(() => {
  const trace=document.querySelector('#cpu-trace');
  if(!trace) return;
  // Stable falling-edge snapshots of the pinned RTL testbench. These are
  // simulation times, not a claim about hardware clock speed or performance.
  const frames=[
    {time:170,fetch:5,fetchInstruction:'D = D − A',execute:6,executeInstruction:'D;JGT',d:5,predicted:5,actual:5,state:'correct',explanation:'I have a 5 in D. Do I want to go back to address 5? Yes.'},
    {time:180,fetch:6,fetchInstruction:'D;JGT',execute:5,executeInstruction:'D = D − A',d:5,predicted:6,actual:6,state:'subtract',explanation:'5 − 5 = 0. I don’t get to write the 0 to D till 185 ns.'},
    {time:190,fetch:5,fetchInstruction:'D = D − A',execute:6,executeInstruction:'D;JGT',d:0,predicted:5,actual:7,state:'mispredict',explanation:'I have a 0 in D. Do I still want to go back to 5? No. I’m on the wrong path.'},
    {time:200,fetch:7,fetchInstruction:'NOP',execute:null,executeInstruction:'Inserted NOP',d:0,predicted:null,actual:null,state:'bubble',explanation:'At 195 ns I discarded D=D-A and put a NOP there. What’s at imem[7]?'},
    {time:210,fetch:8,fetchInstruction:'@1',execute:7,executeInstruction:'NOP',d:0,predicted:8,actual:8,state:'recovered',explanation:'Another NOP. Line 49 of mod_cpu_tests.sv puts 1000_101010_000_000 there. That’s the 8a80 in the CSV.'}
  ];
  const encoding={'D = D − A':'0xe4d0','D;JGT':'0xe301','NOP':'0x8a80','Inserted NOP':'0x8a80','@1':'0x0001'};
  let index=0,discard=null;
  const set=(id,value)=>trace.querySelector(id).textContent=value;
  function render(){
    const f=frames[index];
    discard?.remove();
    if(index===3){
      discard=document.createElement('div');discard.className='trace-discard';
      const label=document.createElement('small');label.textContent='Discarded at 195 ns';
      const wrong=document.createElement('s');wrong.textContent='Address 5 · '+frames[2].fetchInstruction;
      discard.append(label,wrong);
      trace.querySelector('#cpu-trace-fetch').append(discard);
      if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === false)
        discard.animate([{transform:'translateX(-12px)',opacity:.2},{transform:'translateX(0)',opacity:1}],{duration:200,easing:'ease-out'});
    }
    trace.dataset.time=f.time;trace.dataset.state=f.state;
    set('#trace-time',`${f.time} ns`);
    set('#trace-fetch-address',`Address ${f.fetch}`);set('#trace-fetch-instruction',f.fetchInstruction);
    set('#trace-execute-address',f.execute===null?'Bubble · no program address':`Address ${f.execute}`);
    set('#trace-execute-instruction',f.executeInstruction);set('#trace-register-d',String(f.d));
    set('#trace-prediction',f.predicted===null?'':`Predicted next: ${f.predicted} · Actual next: ${f.actual}`);
    set('#trace-summary',f.explanation);
    set('#trace-fetch-note',encoding[f.fetchInstruction]);
    set('#trace-execute-note',encoding[f.executeInstruction]);
    trace.querySelector('#trace-prev').disabled=index===0;
    trace.querySelector('#trace-next').disabled=index===frames.length-1;
  }
  trace.querySelector('#trace-prev').addEventListener('click',()=>{index=Math.max(0,index-1);render();});
  trace.querySelector('#trace-next').addEventListener('click',()=>{index=Math.min(frames.length-1,index+1);render();});
  trace.querySelector('#trace-reset').addEventListener('click',()=>{index=0;render();});
  trace.querySelector('.trace-controls').hidden=false;
  render();
})();
