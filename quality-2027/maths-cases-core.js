(function(W){'use strict';
const B={};const num=x=>Number(x.toPrecision(5)).toString(), money=x=>'$'+x.toFixed(2), N=(s,k=8)=>s%k+2;
const fact=n=>{let a=1;for(let i=2;i<=n;i++)a*=i;return a},choose=(n,r)=>fact(n)/(fact(r)*fact(n-r));
function add(k,model,prompt,first,second,third,check){B[k]=()=>({model,prompt,steps:[first,second,third],check})}
function dyn(k,model,fn,check){B[k]=s=>({model,...fn(s),check})}
function use(k,base){B[k]=B[base]}
function caseFor(k,s=0){return B[k]?.(Math.abs(Math.floor(s)))}
W.MathCases2027={B,num,money,N,fact,choose,add,dyn,use,caseFor};
})(window);
