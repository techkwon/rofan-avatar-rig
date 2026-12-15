// Uniform arc-length sampling keeps the metal links the same size, even on
// the steep sides of a loop. Only the bend changes, never either attachment.
export function thread(start,end,depth,bias,segments,flex=0,lift=0){
 const x=start[0],y=start[1],dx=end[0]-x,dy=end[1]-y;
 const count=Math.max(32,segments*4);
 let length=0;
 const pts=[[x,y,0]];
 for(let i=1;i<=count;i++){
   const t=i/count,k=4*t*(1-t);
   const wave=Math.sin(Math.PI*2*t);
   const u=x+dx*t+(bias+flex*wave)*k,v=y+dy*t+(depth+lift*wave)*k;
   length+=Math.hypot(u-pts[i-1][0],v-pts[i-1][1]);pts.push([u,v,length]);
 }
 let j=1;
 const result=[];
 for(let i=0;i<=segments;i++){
   const target=length*i/segments;
   while(j<count&&pts[j][2]<target)j++;
   const a=pts[j-1],b=pts[j],g=(target-a[2])/Math.max(.00001,b[2]-a[2]);
   result.push([a[0]+(b[0]-a[0])*g,a[1]+(b[1]-a[1])*g]);
 }
 return {points:result,length};
}

const lengths=new WeakMap();
export function fitCord(cord,start,end,bias,flex,lift){
 let rest=lengths.get(cord);
 if(!rest){
   rest=thread(cord.start,cord.end,cord.depth,cord.bias,cord.spans).length;
   lengths.set(cord,rest);
 }
 const dx=end[0]-start[0],dy=end[1]-start[1];
 // A small depth correction keeps a suspended chain from stretching when
 // its pins rise independently. Leave a little slack for foreshortening.
 const straight=Math.hypot(dx,dy);
 const reference=Math.hypot(cord.end[0]-cord.start[0],cord.end[1]-cord.start[1]);
 const desired=Math.max(straight,rest+.16*(straight-reference));
 const test=depth=>thread(start,end,depth,bias,cord.spans,flex,lift);
 let depth=cord.depth;
 let path=test(depth);
 for(let i=0;i<2&&Math.abs(path.length-desired)>.13;i++){
   const derivative=Math.max(.42,(test(depth+1).length-path.length));
   depth=Math.max(cord.depth*.45,Math.min(cord.depth*1.32,depth+(desired-path.length)/derivative));
   path=test(depth);
 }
 return path.points;
}
