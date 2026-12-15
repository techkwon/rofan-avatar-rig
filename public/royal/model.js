import {Atelier} from './atelier.js';
import {uniform} from './wardrobe.js';
import {limbs} from './limbs.js';
import {mantle} from './mantle.js';
import {sculpt} from './sculpt.js';
import {expression} from './expression.js';
import {hair} from './hair.js';
import {earring} from './earring.js';
import {readImage} from '../artwork.js';

const surfaces=[uniform,limbs,mantle,sculpt,expression,hair,earring];
export function assemble(mesh,duke){
  for(const build of surfaces)build(mesh,duke);
  return {duke,...mesh.finish()};
}
export async function loadModel(character){
  const mesh=new Atelier();
  // The geometry carries its own skin tones. Artwork adds lip and nose detail.
  const portrait=await readImage(character+'-turnaround').catch(()=>null);
  if(portrait)mesh.texture('portrait',portrait);
  return assemble(mesh,character==='duke');
}
