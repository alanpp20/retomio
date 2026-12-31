import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {name:"Retomio",short_name:"Retomio",description:"Cada oportunidade merece uma segunda chance.",start_url:"/app",scope:"/",display:"standalone",background_color:"#F7F9F8",theme_color:"#103D39",lang:"pt-BR",icons:[{src:"/brand/icon-192.png",sizes:"192x192",type:"image/png"},{src:"/brand/icon-512.png",sizes:"512x512",type:"image/png"}]};
}
