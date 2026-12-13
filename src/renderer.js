export const ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
export const back=x=>{x=Math.min(1,Math.max(0,x));const c=1.9;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
