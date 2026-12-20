import type { CategoryId } from '../engine/catalog';
import { CategoryArt } from './icons';

// Original category illustrations. Uploaded photographs always take precedence.
export function ResourceArt({kind,category}:{kind:string;category:CategoryId}) {
  const books = category==='school' || kind==='tutor';
  const parcel = kind==='moving-help' || category==='household';
  const screen = category==='electronics';
  const coat = kind==='winter-coat';
  const planks = kind==='lumber-bundle';
  if (!(books || parcel || screen || coat || planks)) return <CategoryArt category={category} size={66}/>;
  return <svg className="resource-art" aria-hidden="true" viewBox="0 0 240 156"
    style={{background:coat?'#dae8f6':books?'#faeacb':screen?'#cce3ea':planks?'#f4ded0':'#d6ede2'}}>
    <ellipse cx="122" cy="131" rx="75" ry="8" fill="#1b373e" opacity=".13"/>
    {coat && <g strokeLinejoin="round">
      <path d="M96 33Q98 4 120 10Q142 5 145 33" fill="#943924"/>
      <path d="M98 25L76 39 53 105 72 113 89 72 86 128H154L151 72 168 113 187 105 164 39 142 25 120 42Z" fill="#db572d"/>
      <path d="M98 25L120 42 142 25M120 42V128M94 104l15-13M146 104l-15-13" stroke="#773220" fill="none" strokeWidth="3"/>
      {[58,78,98,117].map(y=><path key={y} d={`M89 ${y}H151`} stroke="#ac402a" opacity=".6"/>)}
      <path d="M96 26q24-19 48 0l-24 15Z" fill="#f9bc73"/>
    </g>}
    {planks && [0,1,2].map(i=><g key={i} transform={`translate(${i===1?10:0} ${-i*23})`}>
      <path d="M37 92l112-35 50 18-113 36Z" fill="#efb575"/>
      <path d="M37 92v20l49 19v-20Z" fill="#ae5a32"/>
      <path d="M86 111v20l113-36V75Z" fill="#d58746"/>
      <path d="M92 120q35-18 56-18l47-18M47 107q5-6 14 4t18 8" fill="none" stroke="#934d2c" strokeWidth="2"/>
    </g>)}
    {parcel && <g>
      <path d="M54 58l65-25 67 25-66 29Z" fill="#845029"/>
      <path d="M74 57l22-38 30 15-19 44Z" fill="#277868"/>
      <path d="M112 77l17-49 32 9-14 44Z" fill="#e47344"/>
      <path d="M54 58v55l66 22V80Z" fill="#df9b54"/>
      <path d="M120 80v55l66-22V58Z" fill="#b46a35"/>
      <path d="M54 58l66 22-18 21-66-24Z" fill="#ffcb86"/>
      <path d="M120 80l66-22 17 19-63 24Z" fill="#efb66c"/>
      <path d="M77 90v16l17 6V96Z" fill="#fff2d8"/>
    </g>}
    {books && <g transform="rotate(-8 120 90)">
      {['#186558','#e66a41','#314966'].map((fill,i)=><g key={fill} transform={`translate(${i===1?-10:0} ${-i*31})`}>
        <rect x="55" y="95" width="136" height="31" rx="8" fill={fill}/>
        <path d="M90 100h101q-6 11 0 21H90Z" fill="#fffbed"/>
        <path d="M67 100v21m9-21v21" stroke="#ffce73" strokeWidth="3"/>
        <path d="M95 106h93m-93 8h93" stroke="#dac8aa"/>
      </g>)}
      <path d="M127 39h14v30l-7-6-7 6Z" fill="#edaf39"/>
    </g>}
    {screen && <g>
      <rect x="54" y="27" width="132" height="89" rx="7" fill="#193c46"/>
      <path fill="#6fbdb2" d="M61 34h118v75H61Z"/>
      <circle cx="144" cy="60" r="15" fill="#ffda89"/>
      <path d="M61 75q41 41 118-8v42H61Z" fill="#247a6c"/>
      <path d="M54 116h132l22 13H32Z" fill="#98aab7"/>
      <path d="M32 129h176l-5 5H37Z" fill="#425666"/>
    </g>}
  </svg>
}
