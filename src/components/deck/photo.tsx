"use client";

import { motion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import { useRef } from "react";

/** A faded cut-out that drifts a little against the page as it scrolls past. */
export function Photo({
  src,
  alt,
  className,
  sizes,
  unoptimized = false,
}: {
  src: string;
  alt: string;
  className: string;
  sizes?: string;
  unoptimized?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [18, -18]);
  return (
    <motion.div ref={ref} className={"ph " + className} style={{ y }}>
      <Image src={src} alt={alt} fill quality={95} sizes={sizes} unoptimized={unoptimized} />
    </motion.div>
  );
}
