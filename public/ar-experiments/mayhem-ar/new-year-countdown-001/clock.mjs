export const TARGET=Date.parse('2027-01-01T00:00:00+11:00');
export function countdown(now,target=TARGET){const left=Math.max(0,Math.ceil((target-now)/1000));return {left,celebrating:now>=target,text:[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':')}}
