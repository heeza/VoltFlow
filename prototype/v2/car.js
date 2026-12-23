// 위에서 본 차. o: {id, off(소등), beams, flash, parts}
function mirror(d){return `<path d="${d}"/><path d="${d}" transform="translate(240 0) scale(-1 1)"/>`}
function car(o={}){const i=o.id||'c',d=o.off;
const body='M120 8C152 8 180 12 195 29C207 43 211 68 212 102L214 180C215.500 250 215.500 320 213 392C211.500 432 208 462 196 477C182 491 152 494 120 494C88 494 58 491 44 477C32 462 28.500 432 27 392C24.500 320 24.500 250 26 180L28 102C29 68 33 43 45 29C60 12 88 8 120 8Z';
const glass='M120 127C146 127 171 133 189 158C193.500 200 193 300 187 358C182.500 392 173 414 160 423C140 430 100 430 80 423C67 414 57.500 392 53 358C47 300 46.500 200 51 158C69 133 94 127 120 127Z';
return `<svg class="car" viewBox="-30 -10 300 530" aria-hidden="true"><defs>
<linearGradient id="${i}b" x1="24" x2="216" y1="0" y2="0" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="${d?'#39443f':'#aeb9b6'}"/><stop offset=".07" stop-color="${d?'#59655f':'#e3e9e7'}"/><stop offset=".2" stop-color="${d?'#6b7872':'#fbfdfc'}"/><stop offset=".5" stop-color="${d?'#74827b':'#ffffff'}"/><stop offset=".8" stop-color="${d?'#647069':'#f3f6f5'}"/><stop offset=".93" stop-color="${d?'#4c5752':'#d5dddb'}"/><stop offset="1" stop-color="${d?'#2f3935':'#9ca8a5'}"/></linearGradient>
<linearGradient id="${i}v" x1="0" x2="0" y1="8" y2="494" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0c2a20" stop-opacity=".2"/><stop offset=".06" stop-color="#0c2a20" stop-opacity="0"/><stop offset=".9" stop-color="#0c2a20" stop-opacity="0"/><stop offset="1" stop-color="#0c2a20" stop-opacity=".3"/></linearGradient>
<linearGradient id="${i}g" x1="50" x2="190" y1="130" y2="430" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${d?'#1a2522':'#3d504c'}"/><stop offset=".3" stop-color="${d?'#0f1815':'#17231f'}"/><stop offset=".62" stop-color="${d?'#0c1412':'#0f1916'}"/><stop offset="1" stop-color="${d?'#18231f':'#30423e'}"/></linearGradient>
<linearGradient id="${i}r" x1="70" x2="180" y1="200" y2="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="${d?.04:.17}"/><stop offset=".45" stop-color="#fff" stop-opacity="${d?.01:.03}"/><stop offset=".46" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="${d?.02:.06}"/></linearGradient>
<linearGradient id="${i}beam" x1="0" x2="0" y1="30" y2="-330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff6d8" stop-opacity=".85"/><stop offset=".35" stop-color="#fff1c4" stop-opacity=".32"/><stop offset="1" stop-color="#fff1c4" stop-opacity="0"/></linearGradient>
<filter id="${i}s" x="-40%" y="-20%" width="180%" height="140%"><feGaussianBlur stdDeviation="13"/></filter><filter id="${i}s2" x="-40%" y="-20%" width="180%" height="140%"><feGaussianBlur stdDeviation="4"/></filter><filter id="${i}s3" x="-60%" y="-30%" width="220%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
<clipPath id="${i}cb"><path d="${body}"/></clipPath></defs>
${o.beams?`<g class="beams" filter="url(#${i}s3)" fill="url(#${i}beam)">${mirror('M180 34L206 48L300 -330L128 -330Z')}</g>`:''}
<path d="${body}" transform="translate(5 14)" fill="#04150e" opacity="${d?.55:.42}" filter="url(#${i}s)"/><path d="${body}" transform="translate(1 4)" fill="#04150e" opacity=".5" filter="url(#${i}s2)"/>
<g fill="${d?'#46524c':'#dfe6e4'}" stroke="#0c2a20" stroke-opacity=".25" stroke-width=".8">${mirror('M208 160C217 155 229 157 231 165C232 174 226 180 212 179Z')}</g>
<path d="${body}" fill="url(#${i}b)"/><g clip-path="url(#${i}cb)">
<path d="${body}" fill="url(#${i}v)"/>
<g fill="none" stroke="#0c2a20" stroke-opacity="${d?.3:.12}" stroke-width="9" filter="url(#${i}s2)">${mirror('M186 150C184 104 176 60 160 26')}</g>
<g fill="none" stroke="#fff" stroke-opacity="${d?.08:.9}" stroke-width="3" filter="url(#${i}s2)">${mirror('M202 110C205 220 205 330 202 430')}</g>
<g class="hood" fill="none" stroke="#0c2a20" stroke-opacity="${d?.55:.32}" stroke-width="1.300"><path d="M58 146C54 104 60 60 80 33C104 25 136 25 160 33C180 60 186 104 182 146"/></g>
<g class="lid" fill="none" stroke="#0c2a20" stroke-opacity="${d?.55:.32}" stroke-width="1.300"><path d="M62 418C62 440 67 461 77 472C104 479 136 479 163 472C173 461 178 440 178 418"/></g>
<g fill="none" stroke="#0c2a20" stroke-opacity="${d?.55:.32}" stroke-width="1.200">${mirror('M192 188C200 187 208 187 216 188M192 274C200 273 208 273 216 274M184 362C196 358 206 360 214 372')}</g>
<g stroke="#0c2a20" stroke-opacity=".38" stroke-width="2.200" stroke-linecap="round">${mirror('M208.500 246V262M208 332V348')}</g>
</g>
<path d="${glass}" fill="url(#${i}g)"/><path d="${glass}" fill="none" stroke="#04150e" stroke-opacity=".5"/>
<g fill="none" stroke="url(#${i}b)" stroke-width="5" stroke-linecap="round">${mirror('M184 164C177 178 171 191 168 206C172 260 172 316 166 366C163 388 158 402 152 416')}</g>
<g stroke="${d?'#2a3531':'#5a6a66'}" stroke-width="2.200" fill="none"><path d="M71 206C100 199 140 199 169 206"/><path d="M75 368C102 374 138 374 165 368"/>${mirror('M171 276L190 275')}</g>
<path d="M75 211C102 204 138 204 165 211C169 262 168 314 162 363C137 368 103 368 78 363C72 314 71 262 75 211Z" fill="url(#${i}r)"/>
<path d="M70 160C95 144 145 144 170 160L158 192C135 188 105 188 82 192Z" fill="#fff" opacity="${d?.03:.09}"/>
<g fill="${o.beams?'#fff8df':d?'#7d8b85':'#f4faf8'}" stroke="#0c2a20" stroke-opacity=".5" stroke-width=".9">${mirror('M181 25C197 32 205 48 208 74C201 62 193 47 176 33Z')}</g>
<g class="tail" fill="none" stroke="${o.flash?'#ff5b43':d?'#74251d':'#c5311f'}" stroke-width="4" stroke-linecap="round"><path d="M44 468C58 485 86 487 120 487C154 487 182 485 196 468"/></g>
<path d="M29 428C31 440 33 448 36 455" stroke="${o.charging?'#23e39b':d?'#4e5c56':'#8d9a96'}" stroke-width="3.500" stroke-linecap="round" fill="none"/>
</svg>`}
