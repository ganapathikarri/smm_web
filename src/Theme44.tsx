import {useState} from 'react';
import {Droplets,Sun} from 'lucide-react';
const key='nahealth.appearance';
function load(){
 try{return localStorage.getItem(key)==='blue'}catch{return false}
}
function apply(blue:boolean){
 document.documentElement.dataset.appearance=blue?'blue':'white';
}
apply(load());
export function Theme44(){
 const [blue,set]=useState(load);
 const label=blue?'Switch to white theme':'Switch to blue theme';
 return <button type="button" className="theme44" title={label} aria-label={label} aria-pressed={blue}
  onClick={()=>{apply(!blue);set(!blue);try{localStorage.setItem(key,!blue?'blue':'white')}catch{ /* session only */ }}}>
  {blue?<Sun size={18}/>:<Droplets size={18}/>}<span>{blue?'White':'Blue'}</span>
 </button>;
}
