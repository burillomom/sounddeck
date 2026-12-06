import { useRef } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import liberty4Img from "../assets/products/liberty4_nc.webp";
import lifeQ30Img from "../assets/products/life_q30.webp";
import kubaDiscoImg from "../assets/products/kuba_disco.webp";
import arcanoShp80Img from "../assets/products/arcano_shp80.webp";
import trnConchImg from "../assets/products/trn_conch.webp";
import type { AnyDeviceModel } from "../types";

interface Props {
  model: AnyDeviceModel;
  standby: boolean;
  modeClass: string;
}

const PRODUCT_MEDIA: Record<AnyDeviceModel, { src: string; alt: string }> = {
  liberty4_nc: { src: liberty4Img, alt: "Soundcore Liberty 4 NC" },
  life_q30: { src: lifeQ30Img, alt: "Soundcore Life Q30" },
  life_q30_cc: { src: lifeQ30Img, alt: "Soundcore Life Q30" },
  kuba_disco: { src: kubaDiscoImg, alt: "Kuba Disco" },
  arcano_shp80: { src: arcanoShp80Img, alt: "Arcano SHP80" },
  trn_conch: { src: trnConchImg, alt: "TRN Conch" },
};

export function ProductStageVisual({ model, standby, modeClass }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rotateY = useSpring(useTransform(rawX, [-1, 1], [-8, 8]), {
    stiffness: 200,
    damping: 26,
    mass: 0.75,
  });
  const rotateX = useSpring(useTransform(rawY, [-1, 1], [6, -6]), {
    stiffness: 200,
    damping: 26,
    mass: 0.75,
  });
  const imgX = useSpring(useTransform(rawX, [-1, 1], [-6, 6]), {
    stiffness: 180,
    damping: 24,
  });
  const imgY = useSpring(useTransform(rawY, [-1, 1], [-5, 5]), {
    stiffness: 180,
    damping: 24,
  });
  const sheenBg = useTransform(
    [rawX, rawY],
    ([x, y]: number[]) =>
      `radial-gradient(circle at ${50 + x * 28}% ${50 + y * 28}%, rgba(255,255,255,0.12), transparent 54%)`
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    rawX.set(Math.max(-1, Math.min(1, nx)));
    rawY.set(Math.max(-1, Math.min(1, ny)));
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const { src, alt } = PRODUCT_MEDIA[model];

  return (
    <div
      ref={wrapRef}
      className={`product-stage ${standby ? "standby" : ""}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="product-horizon" aria-hidden="true" />
      <div className={`product-field ${modeClass}`} aria-hidden="true" />

      {/* One-shot acoustic ripple on mode change (no continuous loop) */}
      {!reducedMotion && !standby && (
        <motion.div
          key={modeClass}
          className={`product-ripple ${modeClass}`}
          aria-hidden="true"
          initial={{ scale: 0.55, opacity: 0.55 }}
          animate={{ scale: 1.18, opacity: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />
      )}

      <motion.div
        className="product-rig"
        style={reducedMotion ? undefined : { rotateX, rotateY }}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={model}
            src={src}
            alt={alt}
            draggable={false}
            className="product-img"
            style={reducedMotion ? undefined : { x: imgX, y: imgY }}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.93, filter: "blur(8px)" }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, filter: "blur(0px)" }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, filter: "blur(5px)" }
            }
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          />
        </AnimatePresence>

        {!reducedMotion && (
          <motion.div
            className="product-sheen"
            style={{ background: sheenBg }}
            aria-hidden="true"
          />
        )}
      </motion.div>
    </div>
  );
}
