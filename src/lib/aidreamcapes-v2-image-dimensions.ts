/**
 * Intrinsic dimensions for the six repeated navigation images that appear on
 * nearly every page. The stylesheet still controls the rendered box; these
 * values only let the browser reserve the correct aspect ratio before decode.
 */
const INTRINSIC_IMAGE_SIZES: Readonly<Record<string, { width: number; height: number }>> = {
  "/ai-image-generation/q9-head-phone-grip-demo-640.webp": { width: 640, height: 640 },
  "/ai-image-generation/q1-home-picker-mask-640.webp": { width: 640, height: 640 },
  "/ai-image-generation/k1-product-videos-template-table-lamp-640.webp": { width: 640, height: 360 },
  "/ai-image-generation/rc1-tpl-color-cover.webp": { width: 1280, height: 960 },
  "/ai-image-generation/p-angle.webp": { width: 900, height: 506 },
  "/ai-image-generation/p-pack-r1.webp": { width: 1280, height: 960 }
};

export function aidreamcapesV2IntrinsicImageSize(src: string | undefined): { width: number; height: number } | undefined {
  return src ? INTRINSIC_IMAGE_SIZES[src] : undefined;
}
