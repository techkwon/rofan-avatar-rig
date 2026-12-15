import {readImage} from './artwork.js';
// Coordinates in the neutral full-length drawing. "Left" and "right" are screen sides.
export const rigs = {
  prince: {
    origin:[433,4,512,.442], ear:[631,353,450], eyes:[446,575,275], lip:[512,389,45],
    neck:'M0 0H887V207H485V201H0Z',
    arms:['M174 593L273 593L268 682L254 739L260 825L263 875L266 912Q265 921 258 914L245 872L245 908L266 935L266 946Q267 956 256 950L163 964Z',
          'M577 594L639 594L651 742Q659 805 649 834L639 838L636 894L624 925L583 953Q573 951 579 939L597 914L602 873L590 916Q576 925 579 906L585 858L593 833L584 827L587 777Z'],
    pivots:[[230,603,226,819],[609,603,615,819]],
    legs:['M295 854L321 813L347 765L424 770L434 821L406 956L390 1110L384 1300L365 1576L365 1774H237V1620L285 1550L291 1325L289 1271L300 1125Z',
          'M431 819L441 766L520 766L523 794L562 852L547 1120L560 1300L568 1600L618 1774H477L470 1570L478 1460L463 1170Z'],
    legX:[334,517],jewels:[[434,269],[317,307],[566,298],[434,625]],
    pendant:[[432,292,34],[563,311,31],[262,420,93]], collar:[434,270]
  },
  duke: {
    origin:[443,7,519,.475],ear:[638,339,437],eyes:[458,578,274],lip:[521,383,39],
    neck:'M0 0H887V162H524L510 183L504 218L489 211L485 201H397L389 188L369 172H0Z',
    arms:['M249 596L304 596L291 732L284 741L285 815L277 826L289 866L297 916Q293 931 285 921L267 879L270 908L277 928L301 951L297 966L259 949L232 905L231 830L224 817L226 746Z',
          'M583 594H636L655 734L664 812L654 829L656 900L630 945L596 969L586 958L614 921L622 878L604 914Q596 931 591 918L595 875L610 827L606 817L598 754L604 741Z'],
    pivots:[[277,607,253,817],[612,602,635,817]],
    legs:['M313 812L422 848L444 786L425 1020L401 1230L388 1440L365 1774H250L289 1529L294 1321L311 1145Z',
          'M445 781L473 849L570 815L572 1168L593 1515L623 1774H506L497 1390L480 1200Z'],
    legX:[339,551],jewels:[[446,302],[328,347],[556,347],[445,598]],
    pendant:[[447,331,38],[557,363,63],[329,361,68]],collar:[446,302]
  }
};

function bitmap(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
}
function layer(source,path,erase=false) {
  const c=bitmap(source.width,source.height);
  if(erase) {
    c.drawImage(source,0,0);
    c.globalCompositeOperation='destination-out';
    c.fill(new Path2D(path));
  } else {
    c.clip(new Path2D(path)); c.drawImage(source,0,0);
  }
  return c.canvas;
}
export async function loadModel(name) {
  const spec=rigs[name], duke=name==='duke';
  const [full,portrait,arm]=await Promise.all([readImage(name+'-full'),readImage(name),
    readImage(name+'-arm').catch(()=>null)]);
  const base=layer(full,spec.neck,true);
  const parts=[];
  function sprite(type,source,x,y,w,h,cols,rows) {
    // Atlas tiles are clipped to the tight working area of each mesh.
    const tile=bitmap(w,h);
    tile.drawImage(source,x,y,w,h,0,0,w,h);
    parts.push({type,source:tile.canvas,x,y,w,h,cols,rows});
  }
  const bg=base.getContext('2d');
  if(duke){
    // Complete the fur hidden by the earring in the full length drawing.
    bg.save();bg.globalCompositeOperation='source-over';
    bg.clip(new Path2D('M486 222L486 207Q499 197 521 196L516 215Z'));
    bg.drawImage(full,520,196,35,26,486,196,35,26);bg.restore();
  }
  const lining=bitmap(887,1774);
  const cloth=lining.createLinearGradient(179,0,675,0);
  const stops=duke?['#210915','#581129','#2b0918','#701831','#170815','#571229','#22091c']:
                   ['#14163e','#333575','#14153d','#25285f','#101233','#272858','#101232'];
  stops.forEach((s,i)=>cloth.addColorStop(i/(stops.length-1),s));
  lining.fillStyle=cloth;
  lining.fill(new Path2D(duke?'M197 524H690L766 1468Q424 1500 164 1463Z':
    'M317 655L592 547L651 605L701 1496L236 1506Z'));
  // Curved hem behind the boot cutouts stays continuous during a stride.
  lining.fill(new Path2D(duke?
    'M282 1395H601L606 1545Q551 1537 520 1541Q474 1552 411 1543Q362 1538 281 1547Z':
    'M279 1370H567L565 1528Q523 1518 481 1533Q404 1524 387 1535Q323 1522 278 1537Z'));
  // The fabric exposed behind each moving hand is a continuation of the cape folds.
  lining.save();
  lining.globalCompositeOperation='source-atop';
  if(duke){
    lining.drawImage(full,181,1033,119,344,190,560,128,440);
    lining.drawImage(full,578,1033,117,344,574,562,121,449);
  }else{
    lining.translate(0,962);lining.scale(1,-1);
    lining.drawImage(full,553,962,124,189,553,0,124,400);
  }
  lining.restore();
  sprite(0,lining.canvas,120,500,665,1070,54,80);
  bg.globalCompositeOperation='destination-out';
  const clear=duke
    ? ['M247 600H306L304 921Q321 1000 267 972L219 922Z','M579 592H642L671 927Q603 1003 584 967L576 924Z']
    : ['M174 593H273L268 682L254 739L260 825L267 887L268 953L163 964Z','M576 594L643 594L659 822L642 953L569 958L572 833L584 764Z'];
  // The surrounding cloak stays in the back plane when the gloves rotate.
  bg.save();
  bg.beginPath();bg.rect(0,610,887,1164);bg.clip();
  for(const path of [...clear,...spec.arms,...spec.legs])bg.fill(new Path2D(path));
  bg.restore();
  // Separate the upper tunic from the boots so each knee can lift independently.
  sprite(1,base,0,0,887,1774,156,285);
  for(let i=0;i<2;i++) {
    sprite(2+i,layer(full,spec.legs[i]),i?395:206,746,260,1028,24,80);
    sprite(4+i,layer(full,spec.arms[i]),i?526:152,560,180,434,26,52);
  }
  // The jawline and the ear stud travel with the head. The throat stays
  // in the coat, including when a tilt reveals skin hidden in the painting.
  const earPath=duke?
    'M634 338L642 338L642 345L640 351L644 357L652 369L655 379L649 384L646 394L640 403L645 423L639 439L631 423L635 405L633 400L624 385L621 379L625 368L634 356Z':
    'M625 352L636 352L635 364L638 374L635 382L643 394L635 404L634 414L641 431Q641 451 631 451Q621 451 622 431L628 412L626 405L619 394L626 381L622 374L628 363Z';
  const jaw=duke?
    'M254 0H770V338L687 334Q680 352 663 362Q673 351 675 335Q661 359 655 366L660 340L648 346L645 338Q633 347 622 340C615 364 611 377 596 394C580 413 549 443 541 447Q534 453.5 517 452.8Q505 453 493 445C477 433 445 403 432 384Q423 370 416 342Q403 353 390 338Q400 363 390 378Q390 371 380 345Q374 335 369 333L379 356Q350 330 350 305L254 332Z':
    'M254 0H770V375L663 376Q652 365 652 346L643 370L644 351Q636 360 616 354C609 381 605 388 589 406C572 424 544 453 532 461C526 466.5 519 466.8 511 466.6C499 466.6 494 465.6 483 457C464 442 433 411 421 395Q413 386 405 354Q407 393 387 419Q403 388 395 368L391 389Q394 373 388 360Q386 375 374 380Q389 358 364 338L354 361H254Z';
  const head=layer(portrait,jaw);
  const h=head.getContext('2d');
  h.globalCompositeOperation='destination-out';
  h.fill(new Path2D(earPath));
  // A foreground lock can swing across the brow without displacing the eye.
  const fringePath=duke?
    'M475 220H534Q536 249 531 259Q529 291 556 303Q539 299 525 275Q519 299 494 314Q506 303 508 290Q503 300 482 308Q508 294 499 261Q480 239 475 220Z':
    'M461 209H497Q506 224 508 244Q517 268 514 273Q524 291 544 301Q524 297 511 282Q497 307 465 317Q492 302 498 282Q489 295 470 300Q498 284 492 259Q474 248 461 209Z';
  const fringe=layer(portrait,fringePath);
  const skinBehind=h.createLinearGradient(duke?485:474,0,duke?551:543,0);
  const swatch=duke?['#cfaaa6','#c08c86','#a77570','#e1c1bd','#d9b1ad']:
    ['#edcdc7','#e8c8c0','#d1a89c','#f8dcd3','#edcdc7'];
  swatch.forEach((tone,i)=>skinBehind.addColorStop(i/4,tone));
  h.globalCompositeOperation='source-over';h.fillStyle=skinBehind;
  h.save();
  h.beginPath();h.rect(453,239,114,92);h.clip();
  h.fill(new Path2D(fringePath));h.restore();
  const neck=bitmap(1024,512);
  const shape=duke?'M451 304H588Q617 361 616 475L588 494H455L422 475Q424 373 451 304Z':
    'M448 309H572Q608 375 607 480L561 501H451L416 480Q414 379 448 309Z';
  neck.save();
  neck.clip(new Path2D(shape));
  const skin=neck.createLinearGradient(duke?422:413,0,duke?616:608,0);
  const tones=duke?['#f2e6fc','#ceacb3','#b8837e','#9d6964','#c18884','#dfb2b0','#f6d3ce','#c69490']:
    ['#a47364','#e4bdb3','#dbada2','#bf8d7e','#d9ad9e','#f6daca','#ffede4','#efcbbb'];
  for(const [k,stop] of [0,.08,.21,.39,.56,.73,.9,1].entries())skin.addColorStop(stop,tones[k]);
  neck.fillStyle=skin;neck.fillRect(395,315,250,190);
  neck.strokeStyle=duke?'#512b40':'#7e493a';neck.lineWidth=2;neck.stroke(new Path2D(shape));
  neck.restore();
  // Retain the painted collar beneath the jaw instead of rotating it with the face.
  const join=duke?454:468;
  const blend=bitmap(1024,512);
  blend.drawImage(portrait,0,0);
  blend.globalCompositeOperation='destination-out';
  blend.filter='blur(6px)';
  blend.fill(new Path2D(jaw));
  blend.lineWidth=18;blend.stroke(new Path2D(jaw));
  blend.filter='none';
  blend.fill(new Path2D(jaw));
  blend.fill(new Path2D(earPath));
  blend.globalCompositeOperation='destination-in';
  const ramp=blend.createLinearGradient(0,join-86,0,join+7);
  ramp.addColorStop(0,'transparent');ramp.addColorStop(1,'white');
  blend.fillStyle=ramp;blend.fillRect(0,0,1024,512);
  neck.save();
  neck.clip(new Path2D(duke?'M420 341H618V456L626 463V510H405V459L420 453Z':
    'M415 350H606V456L630 471V510H392L416 458Z'));
  neck.drawImage(blend.canvas,0,0);
  neck.restore();
  neck.globalCompositeOperation='destination-in';
  const fade=neck.createLinearGradient(0,join,0,join+25);
  fade.addColorStop(0,'white');fade.addColorStop(1,'transparent');
  neck.fillStyle=fade;neck.fillRect(0,0,1024,512);
  sprite(9,neck.canvas,380,303,270,206,48,32);
  sprite(6,head,262,0,490,496,126,130);
  sprite(10,fringe,451,201,115,125,36,40);
  sprite(7,layer(portrait,earPath),610,323,54,145,16,46);
  if(arm)sprite(8,arm,0,0,arm.width,arm.height,60,14);
  return {name,spec,parts,portrait,full};
}
