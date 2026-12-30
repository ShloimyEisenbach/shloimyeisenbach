import { Link } from 'react-router-dom'
import { DiscoveryButton } from '@/components/Discovery'
import { useMeta } from '@/lib/meta'

export default function NotFound() {
  useMeta('Not found')
  return (
    <section className="wrap grid min-h-[80vh] place-items-center pt-28 text-center">
      <div>
        <h1 aria-label="Page not found" className="display chrome-text text-[clamp(6rem,22vw,16rem)]">404</h1>
        <p className="mt-2 text-xl">This page doesn’t exist, or it moved.</p>
        <div className="mt-8 flex justify-center gap-3"><Link to="/" className="btn btn-primary">Go home</Link><DiscoveryButton variant="button" /></div>
      </div>
    </section>
  )
}
