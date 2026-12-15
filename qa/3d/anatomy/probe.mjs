import {scan,samples} from './register.mjs';
const {points,hinge}=scan();
console.log('joint',hinge);
for(const a of samples(points))console.log(a.map(v=>String(v??'.').padStart(6)).join(' '));
