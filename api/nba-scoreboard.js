export default async function handler(req,res){
const date=String(req.query.date||'');
if(!/^\d{8}$/.test(date))return res.status(400).json({ok:false,message:'Invalid date'});
try{const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+date,{signal:AbortSignal.timeout(8000)});
if(!r.ok)throw Error('ESPN unavailable');
const data=await r.json();if(!Array.isArray(data.events))throw Error('Invalid ESPN response');
res.setHeader('Cache-Control','public, s-maxage=20, stale-while-revalidate=30');
return res.status(200).json({ok:true,events:data.events,generatedAt:new Date().toISOString()});
}catch(e){res.setHeader('Cache-Control','no-store');return res.status(502).json({ok:false,message:'NBA scoreboard unavailable'});}
}