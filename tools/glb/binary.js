// glTF 2.0 core only. Image data, motion curves and geometry share one
// little-endian BIN chunk, with independent four-byte aligned buffer views.
const glTypes={Float32Array:5126,Uint8Array:5121,Uint16Array:5123,Uint32Array:5125};
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const aligned=n=>(n+3)&~3;

export class BinaryScene {
  constructor(name){
    this.json={
      asset:{version:'2.0',generator:'Rêverie · Royal Atelier'},
      scene:0,scenes:[{name,nodes:[]}],nodes:[],skins:[],meshes:[],animations:[],
      samplers:[{minFilter:9987,magFilter:9729,wrapS:33071,wrapT:33071}],
      textures:[],images:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]
    };
    this.blocks=[];
    this.length=0;
  }
  view(array,target=undefined){
    const block=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    const view={buffer:0,byteLength:block.byteLength,byteOffset:this.length,target};
    this.blocks.push(block);
    this.length+=aligned(block.byteLength);
    return this.json.bufferViews.push(view)-1;
  }
  accessor(array,type,target=undefined,bounds=false,normalized=false){
    const width=widths[type],componentType=glTypes[array.constructor.name];
    if(!width||!componentType||!array.length||array.length%width)throw Error('잘못된 GLB 데이터 형식 '+type);
    const bufferView=this.view(array,target);
    const acc={bufferView,type,componentType,count:array.length/width};
    if(normalized)acc.normalized=true;
    if(bounds){
      const min=Array(width).fill(Infinity),max=Array(width).fill(-Infinity);
      for(let i=0;i<array.length;i++){
        const k=i%width;
        min[k]=Math.min(min[k],array[i]);max[k]=Math.max(max[k],array[i]);
      }
      if(!min.every(Number.isFinite)||!max.every(Number.isFinite))throw Error('GLB 좌표 오류');
      Object.assign(acc,{min,max});
    }
    return this.json.accessors.push(acc)-1;
  }
  async image(name,canvas){
    if(!name||!canvas)throw Error('GLB 텍스처 누락 '+name);
    const png=await new Promise((resolve,reject)=>{
      canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG 저장 실패 '+name)),'image/png');
    });
    const bufferView=this.view(new Uint8Array(await png.arrayBuffer()));
    const source=this.json.images.push({name,mimeType:'image/png',bufferView})-1;
    return this.json.textures.push({name,source,sampler:0})-1;
  }
  finish(){
    this.json.buffers[0].byteLength=this.length;
    const json=new TextEncoder().encode(JSON.stringify(this.json));
    const n=aligned(json.length),output=new Uint8Array(28+n+this.length);
    const view=new DataView(output.buffer);
    const u32=(o,v)=>view.setUint32(o,v,true);
    u32(0,0x46546c67);u32(4,2);u32(8,output.length);
    u32(12,n);u32(16,0x4e4f534a);output.set(json,20);
    output.fill(32,20+json.length,20+n);
    u32(20+n,this.length);u32(24+n,0x004e4942);
    for(const [i,block] of this.blocks.entries()){
      output.set(block,28+n+this.json.bufferViews[i].byteOffset);
    }
    return output;
  }
}
