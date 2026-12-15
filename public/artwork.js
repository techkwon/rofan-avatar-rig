// The release embeds the illustrations. Source previews still resolve relative
// to this module, including when a separate inspection tool imports it.
export function artwork(key){
  return globalThis.artwork?.[key] || new URL('assets/'+key+'.webp',import.meta.url).href;
}

export function readImage(key){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const clear=()=>{clearTimeout(timer);img.onload=img.onerror=null};
    const fail=()=>{clear();reject(Error('이미지를 열 수 없습니다 ('+key+')'))};
    const timer=setTimeout(fail,12000);
    img.onload=()=>{
      if(!img.naturalWidth)return fail();
      clear();resolve(img);
    };
    img.onerror=fail;
    img.src=artwork(key);
  });
}
