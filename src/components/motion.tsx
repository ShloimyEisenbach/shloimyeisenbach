import { motion, useMotionValue, useSpring, useTransform, useReducedMotion, useInView, useScroll, useVelocity, useAnimationFrame } from 'motion/react'
import { useRef, type ReactNode, type CSSProperties, type ElementType } from 'react'
import { cn } from '@/lib/utils'

/** Line-by-line masked reveal for headings. Each line slides up from behind a mask once. */
export function RevealText({ text, as: Tag = 'h2', className, delay = 0 }: { text: string; as?: ElementType; className?: string; delay?: number }) {
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -12% 0px' })
  const reduce = useReducedMotion()
  const words = text.split(' ')
  return (
    <Tag ref={ref} className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]">
          <motion.span
            className="inline-block"
            initial={reduce ? false : { y: '105%' }}
            animate={inView ? { y: '0%' } : undefined}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: delay + i * 0.035 }}
          >{w}{i < words.length - 1 ? ' ' : ''}</motion.span>
        </span>
      ))}
    </Tag>
  )
}

/** Fades content in on first view. Used sparingly — for groups, not every card. */
export function Reveal({ children, className, delay = 0, y = 24 }: { children: ReactNode; className?: string; delay?: number; y?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: y * 2.4, rotateX: -26, scale: 0.94, transformPerspective: 1100 }} whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }} viewport={{ once: true, margin: '0px 0px -10% 0px' }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay }}>
      {children}
    </motion.div>
  )
}

/** Pulls toward the pointer while hovered. */
export function Magnetic({ children, strength = 0.35, className }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const x = useSpring(0, { stiffness: 220, damping: 18, mass: 0.4 })
  const y = useSpring(0, { stiffness: 220, damping: 18, mass: 0.4 })
  const reduce = useReducedMotion()
  return (
    <motion.div
      ref={ref}
      className={cn('inline-block', className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return
        const r = ref.current!.getBoundingClientRect()
        x.set((e.clientX - r.left - r.width / 2) * strength)
        y.set((e.clientY - r.top - r.height / 2) * strength)
      }}
      onPointerLeave={() => { x.set(0); y.set(0) }}
    >{children}</motion.div>
  )
}

/** 3D tilt with a moving specular highlight. */
export function Tilt({ children, className, max = 8, style }: { children: ReactNode; className?: string; max?: number; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const px = useMotionValue(0.5), py = useMotionValue(0.5)
  const rx = useSpring(useTransform(py, [0, 1], [max, -max]), { stiffness: 180, damping: 20 })
  const ry = useSpring(useTransform(px, [0, 1], [-max, max]), { stiffness: 180, damping: 20 })
  const glare = useTransform([px, py] as never, ([a, b]: number[]) => `radial-gradient(600px circle at ${a * 100}% ${b * 100}%, rgb(255 255 255 / 0.14), transparent 45%)`)
  const reduce = useReducedMotion()
  return (
    <motion.div
      ref={ref}
      className={cn('relative [transform-style:preserve-3d]', className)}
      style={{ ...style, rotateX: reduce ? 0 : rx, rotateY: reduce ? 0 : ry, transformPerspective: 1000 }}
      onPointerMove={(e) => { if (e.pointerType !== 'mouse') return; const r = ref.current!.getBoundingClientRect(); px.set((e.clientX - r.left) / r.width); py.set((e.clientY - r.top) / r.height) }}
      onPointerLeave={() => { px.set(0.5); py.set(0.5) }}
    >
      {children}
      {!reduce && <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: glare }} />}
    </motion.div>
  )
}

/** Parallax: element drifts relative to scroll. */
export { motion }

/** Rises, sharpens and settles into place when scrolled into view; `i` staggers items in a group. */
export function RiseIn({ children, className, i = 0, style }: { children: ReactNode; className?: string; i?: number; style?: CSSProperties }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={className} style={style}
      initial={reduce ? false : { opacity: 0, y: 70, rotateX: -34, scale: 0.9, transformPerspective: 1000 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: (i % 6) * 0.07 }}>
      {children}
    </motion.div>
  )
}

/** Image drifts inside its frame as the page scrolls (gentle depth). */
export function ParallaxMedia({ children, className, amount = 10 }: { children: ReactNode; className?: string; amount?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [`-${amount}%`, `${amount}%`])
  return (
    <div ref={ref} className={cn('relative h-full w-full overflow-hidden', className)}>
      <motion.div className="absolute inset-[-14%_0]" style={reduce ? undefined : { y }}>{children}</motion.div>
    </div>
  )
}

/** Grows from a smaller rounded card to full size as it scrolls into view. */
export function ScrollScale({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] })
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1])
  const opacity = useTransform(scrollYProgress, [0, 0.4], [0.3, 1])
  const rotateX = useTransform(scrollYProgress, [0, 1], [10, 0])
  return <motion.div ref={ref} className={className} style={reduce ? undefined : { scale, opacity, rotateX, transformPerspective: 1200 }}>{children}</motion.div>
}

/** A band of words that slides with the scroll and speeds up when you scroll faster. */
export function VelocityMarquee({ words, className, textClassName }: { words: string[]; className?: string; textClassName?: string }) {
  const reduce = useReducedMotion()
  const base = useMotionValue(0)
  const { scrollY } = useScroll()
  const velocity = useVelocity(scrollY)
  const smooth = useSpring(velocity, { damping: 50, stiffness: 300 })
  const factor = useTransform(smooth, [-2000, 0, 2000], [-1.5, 0, 1.5], { clamp: true })
  const dir = useRef(1)
  const x = useTransform(base, (v) => `${((v % 50) - 50) % 50}%`)
  useAnimationFrame((_, delta) => {
    if (reduce) return
    const f = factor.get()
    if (f < 0) dir.current = -1; else if (f > 0) dir.current = 1
    base.set(base.get() + dir.current * -0.9 * (delta / 1000) * (1 + Math.abs(f)))
  })
  const line = words.join('  ·  ') + '  ·  '
  return (
    <div className={cn('overflow-hidden whitespace-nowrap', className)} aria-hidden>
      <motion.div className="flex w-max" style={{ x }}>
        {[0, 1].map((k) => <span key={k} className={cn('pr-[0.4em] pb-[0.1em]', textClassName)}>{line}{line}</span>)}
      </motion.div>
    </div>
  )
}
