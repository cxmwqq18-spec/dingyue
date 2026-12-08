import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
const db = new PrismaClient();
const slugs = new Set([
  "pink-serum-dropper-routine","serum-nightly-glow","phone-stand-speaker-desk","berry-citrus-iced-drink","matcha-whisk-morning-ugc","candle-cozy-gift","supplement-morning-routine","sneakers-every-day","white-laceup-sneaker-styling","pickleball-paddle-intro",
  "mug-color-reveal-hook","cufflink-detail-demo","kitchen-appliance-evening-demo-reel","talking-head-skin-lesson","post-workout-shaker"
]);
try {
  const pages = await db.livePage.findMany({where:{siteId:"site_aidreamcapes"},select:{id:true,slug:true,title:true,contentJson:true,updatedAt:true}});
  for (const page of pages) {
    const visit=(value,path=[])=>{
      if (!value || typeof value!=="object") return;
      if (Array.isArray(value)) { value.forEach((x,i)=>visit(x,[...path,i])); return; }
      if (typeof value.publicSlug==="string" && slugs.has(value.publicSlug)) {
        console.log(JSON.stringify({page:page.slug,pageTitle:page.title,path:path.join("."),publicSlug:value.publicSlug,label:value.label,keys:Object.keys(value),placement:value.placement,detailAliasOf:value.detailAliasOf,sceneSlug:value.sceneSlug,src:value.image?.src,video:value.video?.src,refs:value.referenceImages?.length},null,2));
      }
      for (const [k,v] of Object.entries(value)) visit(v,[...path,k]);
    };
    visit(page.contentJson);
  }
} finally { await db.$disconnect(); }
