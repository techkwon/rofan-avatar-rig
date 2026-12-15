// Only the neck pivot inherits the chest deformation. The drawing above it
// has a single similarity transform, shared by rendering and pointer targets.
export function headFrame(spec,p) {
  const [ox,oy,ux,scale]=spec.origin;
  const vy=400, x=ox-440, y=oy+vy*scale;
  const t=(y-30)/782, lean=1-t*t*(3-2*t);
  const px=ox+30*p.twist-x*.095*p.twist*p.twist+p.bodyX*(745-y)*.123+
    x*(.042*p.bow+.012*p.breath)+89*p.sway+7.5*p.yaw;
  const py=y+p.bodyX*x*.102+p.twist*.023*x+p.bow*lean*(137+.016*x)+
    p.bodyY*48-p.breath*6-p.jump*161+5.7*p.pitch+1.6*p.bow;
  const theta=.16*p.roll-.033*p.yaw+.108*p.bodyX+.018*p.twist;
  const a=scale*Math.cos(theta),b=scale*Math.sin(theta);
  const tx=px-a*ux+b*vy,ty=py-b*ux-a*vy;
  function map(u,v){return [a*u-b*v+tx,b*u+a*v+ty]}
  // One rigid link per jewel. The second link swings with a delayed weight.
  const [ex,ey,end]=spec.ear;
  const first=-theta-.36*p.earring,second=first-.088*p.earring+.12*p.jewel;
  const joint=ey+(end-ey)*.57;
  const tip=map(ex-Math.sin(first)*(joint-ey)-Math.sin(second)*(end-joint),
    ey+Math.cos(first)*(joint-ey)+Math.cos(second)*(end-joint));
  return {basis:[a,b,tx,ty],map,tip,links:[first,second,joint]};
}
