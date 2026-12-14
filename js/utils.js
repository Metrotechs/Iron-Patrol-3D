'use strict';
/* IRON PATROL — utils.js */
// ---------------- helpers ----------------
function seededVisuals(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

const rnd = (a,b)=>a+Math.random()*(b-a);
const rndi = (a,b)=>Math.floor(rnd(a,b+1));
const pick = arr=>arr[Math.floor(Math.random()*arr.length)];
const clamp = (v,a,b)=>v<a?a:(v>b?b:v);
const lerp = (a,b,t)=>a+(b-a)*t;
const TAU = Math.PI*2;
function angDiff(a,b){ let d=(b-a)%TAU; if(d>Math.PI)d-=TAU; if(d<-Math.PI)d+=TAU; return d; }
function angLerp(a,b,t){ return a+angDiff(a,b)*clamp(t,0,1); }
// A group can own many meshes using the same material. Release each resource
// once, leaving explicitly shared resources alive for subsequent runs.
function disposeObj(o,shared=[]){
  const seen=new Set(shared);
  function release(resource){
    if(!resource || seen.has(resource)) return;
    seen.add(resource);
    resource.dispose();
  }
  o.traverse(c=>{
    if(c.isInstancedMesh)c.dispose();
    release(c.geometry);
    if(Array.isArray(c.material)) c.material.forEach(release);
    else release(c.material);
  });
}

