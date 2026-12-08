import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
const db = new PrismaClient();
const paths=new Set(['/ai-video-generation/washed-graphic-tee-fit-check','/industries/fashion-clothing/washed-graphic-tee-fit-check','/watch/washed-graphic-tee-fit-check','/ai-video-generation/sports-racket-court-tip','/industries/shoes/court-sneakers-racket-court-tip','/watch/sports-racket-court-tip','/ai-video-generation/phone-case-compare','/industries/electronics/phone-case-compare','/watch/phone-case-compare','/ai-video-generation/single-camera-case-fit','/industries/electronics/single-camera-case-fit','/watch/single-camera-case-fit']);
const hits=[];
try {
 const pages=await db.livePage.findMany({where:{siteId:'site_aidreamcapes'},select:{slug:true,contentJson:true}});
 for(const page of pages){
  const visit=(value,path=[])=>{
   if(!value||typeof value!=='object')return;
   if(Array.isArray(value)){value.forEach((v,i)=>visit(v,[...path,i]));return;}
   const texts=[];
   for(const k of ['href','detailHref','url','videoUrl','sourcePath','canonicalPath','slug']) if(typeof value[k]==='string' && paths.has(value[k])) texts.push(`${k}=${value[k]}`);
   if(texts.length) hits.push({page:page.slug,path:path.join('.'),keys:Object.keys(value),texts,label:value.label||value.title||value.t||value.name||''});
   for(const [k,v] of Object.entries(value)) visit(v,[...path,k]);
  };
  visit(page.contentJson);
 }
 console.log(JSON.stringify(hits,null,2));
}finally{await db.$disconnect();}
