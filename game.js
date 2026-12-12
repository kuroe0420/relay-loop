const LIMIT = 10;
const BLUE = 0, ORANGE = 1;
const key = (x, y) => x + ',' + y;
const relays = [[key(3,4),key(7,6)],[key(4,3),key(6,7)]];
const nodes = [[],[]];
const edges = [[],[]];
for (let color=0; color<2; color++) {
  for (let y=0;y<=LIMIT;y++) {
    for (let x=0;x<=LIMIT;x++) {
      if (x%2 !== 1-color || y%2 !== color) continue;
      const id=key(x,y);
      nodes[color].push({id,x,y,relay:relays[color].includes(id)});
      for (const [dx,dy] of [[2,0],[0,2]]) {
        if (x+dx>LIMIT || y+dy>LIMIT) continue;
        const b=key(x+dx,y+dy);
        edges[color].push({id:key(x+dx/2,y+dy/2),a:id,b,x:x+dx/2,y:y+dy/2,h:dx>0,color});
      }
    }
  }
}
const allEdges = edges.flat();
const byColor = edges.map(list=>new Map(list.map(e=>[e.id,e])));
function empty(start=BLUE) {return {board:{},turn:start,history:[],winner:null,reason:null,highlight:[],last:null};}
function legal(state,c=state.turn) {return edges[c].filter(e=>state.board[e.id]===undefined);}
function adjacency(board,c,omit) {
  const graph=new Map(nodes[c].map(n=>[n.id,[]]));
  for (const e of edges[c]) {
    if (board[e.id]!==c || e.id===omit) continue;
    graph.get(e.a).push({to:e.b,id:e.id});
    graph.get(e.b).push({to:e.a,id:e.id});
  }
  return graph;
}
function path(graph,start,target) {
  const q=[start], seen=new Map([[start,null]]);
  for(let i=0;i<q.length;i++){
    const u=q[i];
    if(u===target){
      const route=[];
      for(let v=u;v!==start;){const p=seen.get(v);route.push(p.edge);v=p.from;}
      return route.reverse();
    }
    for(const e of graph.get(u)||[]) if(!seen.has(e.to)){
      seen.set(e.to,{from:u,edge:e.id});q.push(e.to);
    }
  }
  return null;
}
// Vertex-disjoint paths from a relay to opposite sides guarantee a
// single route through the relay; a dangling relay cannot qualify.
function routeThroughRelay(graph,c,relay) {
  const net=new Map(), source=relay+':out', sink='sink', ends=['end0','end1'];
  function add(from,to,cap,bridge=null){
    if(!net.has(from)) net.set(from,[]);
    if(!net.has(to)) net.set(to,[]);
    const f={to,cap,initial:cap,back:net.get(to).length,bridge};
    const r={to:from,cap:0,initial:0,back:net.get(from).length,bridge:null};
    net.get(from).push(f);net.get(to).push(r);
  }
  for(const n of nodes[c]){
    add(n.id+':in',n.id+':out',1);
    const axis=c===BLUE?n.y:n.x;
    if(axis===0 || axis===LIMIT) add(n.id+':out',ends[axis===0?0:1],1);
    for(const e of graph.get(n.id)) add(n.id+':out',e.to+':in',1,e.id);
  }
  add(ends[0],sink,1);add(ends[1],sink,1);
  for(let flow=0;flow<2;flow++){
    const q=[source], seen=new Map([[source,null]]);
    for(let i=0;i<q.length&&!seen.has(sink);i++){
      const u=q[i];
      for(const e of net.get(u)) if(e.cap>0&&!seen.has(e.to)){
        seen.set(e.to,{u,e});q.push(e.to);
      }
    }
    if(!seen.has(sink)) return null;
    for(let v=sink;v!==source;){const {u,e}=seen.get(v);e.cap--;net.get(v)[e.back].cap++;v=u;}
  }
  const result=new Set();
  for(let i=0;i<2;i++){
    const q=[source], seen=new Map([[source,null]]);
    for(let j=0;j<q.length&&!seen.has(sink);j++){
      const u=q[j];
      for(const e of net.get(u)) if(e.initial>0&&e.cap<e.initial&&!seen.has(e.to)){
        seen.set(e.to,{u,e});q.push(e.to);
      }
    }
    if(!seen.has(sink)) throw new Error('Invalid flow');
    for(let v=sink;v!==source;){const {u,e}=seen.get(v);e.cap++;if(e.bridge)result.add(e.bridge);v=u;}
  }
  return [...result];
}
function winningRoute(board,c){
  const graph=adjacency(board,c);
  // Only examine components containing both opposite borders and a relay.
  for(const relay of relays[c]){
    const q=[relay], visited=new Set(q), sides=new Set();
    for(let i=0;i<q.length;i++){
      const [x,y]=q[i].split(',').map(Number), axis=c===BLUE?y:x;
      if(axis===0||axis===LIMIT)sides.add(axis);
      for(const e of graph.get(q[i])) if(!visited.has(e.to)){visited.add(e.to);q.push(e.to);}
    }
    if(sides.size===2){const result=routeThroughRelay(graph,c,relay);if(result)return result;}
  }
  return null;
}
function move(state,id){
  if(state.winner!==null||state.board[id]!==undefined||!byColor[state.turn].has(id)) return state;
  const c=state.turn, e=byColor[c].get(id), board={...state.board,[id]:c};
  const next={...state,board,history:[...state.history,{id,color:c}],last:id,highlight:[]};
  // On the staggered square lattice every simple closed cycle encloses
  // at least one opponent node, at the center of a unit square.
  const cycle=path(adjacency(board,c,id),e.a,e.b);
  const route=winningRoute(board,c);
  if(cycle||route){
    next.winner=c;next.reason=cycle?'囲む':'つなぐ';next.highlight=cycle?[...cycle,id]:route;
    if(cycle&&route)next.reason='囲む・つなぐ';
  }else if(legal(next,1-c).length){next.turn=1-c;}
  else if(legal(next,c).length){next.turn=c;}
  else{next.winner='draw';next.reason='引き分け';}
  return next;
}
function undo(state,start=BLUE){
  return state.history.slice(0,-1).reduce((s,m)=>move(s,m.id),empty(start));
}
export {BLUE,ORANGE,LIMIT,nodes,edges,allEdges,relays,empty,legal,move,undo,winningRoute,adjacency,path};
