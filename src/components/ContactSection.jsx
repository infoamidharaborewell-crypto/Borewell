import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Phone, MapPin, Mail, Clock, Send, CheckCircle2, Wifi, Signal } from 'lucide-react'
import { COMPANY_INFO } from '../data/siteData'

function formatStatusTime() {
  const now = new Date()
  const rawHours = now.getHours()
  const period = rawHours >= 12 ? 'PM' : 'AM'
  const hours12 = rawHours % 12 || 12
  const minutes = String(now.getMinutes()).padStart(2, '0')
  return `${hours12}:${minutes} ${period}`
}

const TOTAL_SPLASH_FRAMES = 75
const SPLASH_DURATION_MS = 3200

function getSplashFrameUrl(idx) {
  const num = String(idx + 1).padStart(2, '0')
  return `/images/splash-frames/frame_${num}.webp`
}

function ContactSplashBackdrop({ targetRef }) {
  const canvasRef = useRef(null)
  const imagesRef = useRef([])
  const activeFrameRef = useRef(0)
  const loadedStartedRef = useRef(false)

  const drawFrame = (frameIdx) => {
    const canvas = canvasRef.current
    const imgs = imagesRef.current
    if (!canvas) return

    let img = imgs[frameIdx]
    if (!img || !img.complete || !img.naturalWidth) {
      img = null
      for (let d = 1; d < TOTAL_SPLASH_FRAMES; d++) {
        const prev = imgs[frameIdx - d]
        if (prev && prev.complete && prev.naturalWidth) {
          img = prev
          break
        }
        const next = imgs[frameIdx + d]
        if (next && next.complete && next.naturalWidth) {
          img = next
          break
        }
      }
    }
    if (!img) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const cw = canvas.clientWidth || 380
    const ch = canvas.clientHeight || 620
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const targetW = Math.round(cw * dpr)
    const targetH = Math.round(ch * dpr)

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const iw = img.naturalWidth
    const ih = img.naturalHeight
    const scale = Math.max(cw / iw, ch / ih)
    const dw = iw * scale
    const dh = ih * scale
    const dx = (cw - dw) * 0.5
    const dy = (ch - dh) * 0.5

    ctx.clearRect(0, 0, cw, ch)
    ctx.drawImage(img, dx, dy, dw, dh)
  }

  useEffect(() => {
    const container = targetRef.current
    if (!container) return

    let cancelled = false
    let rafId = 0
    let playing = false
    let hasPlayed = false

    const startPreload = () => {
      if (loadedStartedRef.current) return
      loadedStartedRef.current = true
      const arr = new Array(TOTAL_SPLASH_FRAMES)
      imagesRef.current = arr

      // Load sequential keyframes first, then fill intermediate frames
      const order = []
      for (let i = 0; i < TOTAL_SPLASH_FRAMES; i += 3) order.push(i)
      for (let i = 0; i < TOTAL_SPLASH_FRAMES; i++) {
        if (i % 3 !== 0) order.push(i)
      }

      for (const idx of order) {
        const img = new Image()
        img.decoding = 'async'
        img.src = getSplashFrameUrl(idx)
        img.onload = () => {
          if (!cancelled && Math.abs(idx - activeFrameRef.current) <= 3) {
            drawFrame(activeFrameRef.current)
          }
        }
        arr[idx] = img
      }
    }

    const playFullSplash = () => {
      if (playing || hasPlayed || cancelled) return
      startPreload()
      hasPlayed = true

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        activeFrameRef.current = TOTAL_SPLASH_FRAMES - 1
        drawFrame(activeFrameRef.current)
        return
      }

      playing = true
      const startMs = performance.now()

      const tick = (now) => {
        if (cancelled) return
        const t = Math.min(1, (now - startMs) / SPLASH_DURATION_MS)
        const nextIdx = Math.min(
          TOTAL_SPLASH_FRAMES - 1,
          Math.floor(t * (TOTAL_SPLASH_FRAMES - 1))
        )
        if (nextIdx !== activeFrameRef.current) {
          activeFrameRef.current = nextIdx
          drawFrame(nextIdx)
        }
        if (t < 1) {
          rafId = requestAnimationFrame(tick)
        } else {
          playing = false
        }
      }

      activeFrameRef.current = 0
      drawFrame(0)
      rafId = requestAnimationFrame(tick)
    }

    const checkVisibilityAndTrigger = () => {
      if (cancelled) return
      const rect = container.getBoundingClientRect()
      const vh = window.innerHeight || document.documentElement.clientHeight || 800
      const visibleTop = Math.max(0, rect.top)
      const visibleBottom = Math.min(vh, rect.bottom)
      const visibleRatio = Math.max(0, visibleBottom - visibleTop) / Math.max(1, rect.height)
      const cardCenterY = rect.top + rect.height * 0.5

      const isOffscreen = rect.bottom <= 0 || rect.top >= vh
      if (isOffscreen) {
        if (hasPlayed && !playing) {
          hasPlayed = false
          activeFrameRef.current = 0
          drawFrame(0)
        }
        return
      }

      // Wait until the card has scrolled up nicely into view so the user sees the full splash
      const scrolledIntoView =
        (cardCenterY <= vh * 0.54 && visibleRatio >= 0.72) ||
        (vh < rect.height + 80 && rect.top <= 96 && visibleRatio >= 0.62)

      if (scrolledIntoView) {
        playFullSplash()
      }
    }

    const preloadObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              if (entries[0]?.isIntersecting) {
                startPreload()
                preloadObserver.disconnect()
              }
            },
            { rootMargin: '600px 0px' }
          )
        : null

    if (preloadObserver) preloadObserver.observe(container)
    else startPreload()

    checkVisibilityAndTrigger()

    let scrollCheckQueued = false
    const scheduleCheck = () => {
      if (!scrollCheckQueued) {
        scrollCheckQueued = true
        requestAnimationFrame(() => {
          scrollCheckQueued = false
          checkVisibilityAndTrigger()
        })
      }
    }

    const onResize = () => {
      drawFrame(activeFrameRef.current)
      scheduleCheck()
    }

    window.addEventListener('scroll', scheduleCheck, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      if (preloadObserver) preloadObserver.disconnect()
      window.removeEventListener('scroll', scheduleCheck)
      window.removeEventListener('resize', onResize)
    }
  }, [targetRef])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block h-full w-full opacity-[0.48] saturate-[1.1]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0c111a]/65 via-[#0c111a]/34 to-[#0c111a]/75" />
    </div>
  )
}

const INITIAL_FORM = {
  name: '',
  phone: '',
  location: '',
  service: '',
  message: '',
}

const FLOATING_INPUT_CLASS =
  'peer w-full rounded-[14px] border border-zinc-700/80 bg-[#070a10]/75 p-3.5 text-[14px] font-medium text-white backdrop-blur-sm outline-none transition focus:border-sky-400 focus:bg-[#070a10]/90 focus:ring-2 focus:ring-sky-400/20 sm:p-4 sm:text-[15px]'

const FLOATING_LABEL_CLASS =
  'pointer-events-none absolute top-3.5 left-3.5 rounded bg-transparent px-1 text-[13px] font-medium text-zinc-300 transition-all sm:top-4 sm:left-4 sm:text-sm peer-focus:-top-2.5 peer-focus:left-3 peer-focus:bg-[#0c111a] peer-focus:px-1.5 peer-focus:text-xs peer-focus:font-semibold peer-focus:text-sky-400 peer-[:not(:placeholder-shown)]:-top-2.5 peer-[:not(:placeholder-shown)]:left-3 peer-[:not(:placeholder-shown)]:bg-[#0c111a] peer-[:not(:placeholder-shown)]:px-1.5 peer-[:not(:placeholder-shown)]:text-xs peer-[:not(:placeholder-shown)]:font-semibold peer-[:not(:placeholder-shown)]:text-sky-400'

export default function ContactSection() {
  const phoneCardRef = useRef(null)
  const mapContainerRef = useRef(null)
  const [loadMap, setLoadMap] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [phoneTime, setPhoneTime] = useState(() => formatStatusTime())

  useEffect(() => {
    const el = mapContainerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setLoadMap(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setLoadMap(true)
          observer.disconnect()
        }
      },
      { rootMargin: '500px 0px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const update = () => setPhoneTime(formatStatusTime())
    update()
    const timer = window.setInterval(update, 15000)
    return () => window.clearInterval(timer)
  }, [])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting || !form.name.trim() || !form.phone.trim()) return

    setSubmitting(true)
    setSubmitError('')

    try {
      const response = await fetch(
        `https://formsubmit.co/ajax/${encodeURIComponent(COMPANY_INFO.email)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            _subject: `New Quote Request: ${form.service || 'Borewell Inquiry'} - ${form.name.trim()}`,
            _template: 'table',
            _captcha: 'false',
            'Customer Name': form.name.trim(),
            'Phone Number': form.phone.trim(),
            'Site Location': form.location.trim() || 'Not specified',
            'Service Needed': form.service || 'Not specified',
            'Project Details': form.message.trim() || 'Not specified',
          }),
        }
      )

      const data = await response.json().catch(() => ({}))
      if (!response.ok || (data.success !== 'true' && data.success !== true)) {
        throw new Error(data.message || 'Unable to send request right now.')
      }

      setSubmitted(true)
    } catch (err) {
      setSubmitError(
        err?.message ||
          `Could not send request. Please call ${COMPANY_INFO.phone} or email ${COMPANY_INFO.email}.`
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      id="contact"
      className="relative overflow-x-clip border-t border-zinc-900/80 bg-[#060a11]/40 py-16 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left Contact Info & Location */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="w-full min-w-0 lg:col-span-5"
          >
            <h2 className="type-section-h2 text-sky-400">Contact Us</h2>
            <p className="type-section-lead mt-3 text-zinc-200">
              24/7 Support in Vadodara &amp; Gujarat
            </p>
            <p className="type-body-sm mt-4 text-zinc-300">
              Ready to start your drilling project? Contact Amidhara Borewell in Tarsali, Vadodara
              for a free consultation, site inspection, water testing quote, or emergency pump
              repair.
            </p>

            <div className="mt-8 w-full space-y-4">
              <a
                href={`tel:${COMPANY_INFO.phone.replace(/\s+/g, '')}`}
                className="flex items-start gap-4 rounded-2xl border border-zinc-800 bg-[#0b1018] p-4 transition hover:border-white/40"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <div className="type-eyebrow text-zinc-400">Direct Dispatch</div>
                  <div className="mt-1 text-base font-semibold text-white tabular-nums">
                    {COMPANY_INFO.phone}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 tabular-nums">
                    {COMPANY_INFO.altPhone}
                  </div>
                </div>
              </a>

              <div className="flex items-start gap-4 rounded-2xl border border-zinc-800 bg-[#0b1018] p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <div className="type-eyebrow text-zinc-400">Base Yard &amp; Office</div>
                  <div className="mt-1 text-sm leading-relaxed text-zinc-200">
                    {COMPANY_INFO.address}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-zinc-800 bg-[#0b1018] p-4">
                  <Mail className="h-4 w-4 text-white" />
                  <div className="type-eyebrow mt-2 text-zinc-400">Email</div>
                  <div className="mt-1 truncate text-xs font-medium text-zinc-200 sm:text-[13px]">
                    {COMPANY_INFO.email}
                  </div>
                </div>
                <div className="min-w-0 rounded-2xl border border-zinc-800 bg-[#0b1018] p-4">
                  <Clock className="h-4 w-4 text-sky-400" />
                  <div className="type-eyebrow mt-2 text-zinc-400">Hours</div>
                  <div className="mt-1 text-xs font-medium text-zinc-200 sm:text-[13px]">
                    Mon – Sun · 24/7 Emergency Support
                  </div>
                </div>
              </div>

              {/* Embedded Google Map from reference repo */}
              <div
                ref={mapContainerRef}
                className="relative h-[230px] w-full overflow-hidden rounded-2xl border border-zinc-800 bg-[#0b1018] shadow-lg sm:h-[260px]"
              >
                {loadMap ? (
                  <iframe
                    title="Amidhara Borewell Vadodara Location Map"
                    src="https://maps.google.com/maps?q=Amidhara+Borewell,+Sahajanand+Krupa+Society,+F/120,+Tarsali,+Vadodara,+Gujarat+390009&t=&z=15&ie=UTF8&iwloc=B&output=embed"
                    style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="block h-full w-full"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs font-medium text-zinc-400">
                    Loading Vadodara Location Map…
                  </div>
                )}
              </div>

              {/* Direct Google Maps Directions Button */}
              <a
                href="https://www.google.com/maps/search/?api=1&query=Amidhara+Borewell+Sahajanand+Krupa+Society+F/120+Tarsali+Vadodara+Gujarat+390009"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open Amidhara Borewell location pin in Google Maps"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-sky-500/15 transition hover:from-sky-400 hover:to-blue-500"
              >
                <MapPin className="h-4 w-4 shrink-0 text-white" />
                <span>Get Directions / Open Marker in Google Maps →</span>
              </a>
            </div>
          </motion.div>

          {/* Right Inquiry Form Inside Mobile Phone Emulator Frame */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="w-full min-w-0 lg:col-span-7 lg:pt-8"
          >
            <div ref={phoneCardRef} className="relative mx-auto w-full max-w-[400px]">
              {/* Side Hardware Keys */}
              <div
                aria-hidden="true"
                className="absolute top-24 -left-1 hidden h-8 w-1 rounded-l-full bg-zinc-700/80 sm:block"
              />
              <div
                aria-hidden="true"
                className="absolute top-36 -left-1 hidden h-12 w-1 rounded-l-full bg-zinc-700/80 sm:block"
              />
              <div
                aria-hidden="true"
                className="absolute top-28 -right-1 hidden h-14 w-1 rounded-r-full bg-zinc-700/80 sm:block"
              />

              {/* Outer Smartphone Bezel */}
              <div className="rounded-[40px] border-[3px] border-zinc-700/75 bg-gradient-to-b from-[#131924] via-[#090d16] to-[#05080f] p-2.5 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.95),0_0_48px_-18px_rgba(56,189,248,0.22)] sm:rounded-[44px] sm:p-3">
                {/* Inner Phone Screen */}
                <div className="relative overflow-hidden rounded-[30px] border border-zinc-800/90 bg-[#0c111a] sm:rounded-[34px]">
                  {/* Scroll-Scrubbed Amidhara Logo Splash Behind Inputs */}
                  <ContactSplashBackdrop targetRef={phoneCardRef} />

                  {/* Mobile Status Bar + Dynamic Notch */}
                  <div className="relative z-10 flex items-center justify-between border-b border-zinc-800/70 bg-[#090d15]/90 px-5 py-2.5 backdrop-blur-sm">
                    <span className="font-mono text-[11px] font-semibold whitespace-nowrap text-zinc-300 tabular-nums">
                      {phoneTime}
                    </span>
                    <div className="flex h-5 w-24 items-center justify-center rounded-full border border-zinc-800 bg-black">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-400/70" />
                    </div>
                    <div className="flex items-center gap-1.5 text-zinc-300">
                      <Signal className="h-3 w-3" />
                      <Wifi className="h-3 w-3" />
                    </div>
                  </div>

                  {/* Screen Content */}
                  <div className="relative z-10 p-4 sm:p-6">
                    {submitted ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex min-h-[430px] flex-col items-center justify-center text-center"
                      >
                        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                          <CheckCircle2 className="h-8 w-8" />
                        </div>
                        <h3 className="font-display mt-5 text-2xl font-bold text-white">
                          Quote Request Received
                        </h3>
                        <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-300">
                          Thank you, <span className="font-medium text-white">{form.name}</span>.
                          Our field coordinator will contact you on{' '}
                          <span className="font-mono text-white">{form.phone}</span> shortly to
                          schedule your {(form.service || 'borewell').toLowerCase()} assessment.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setForm(INITIAL_FORM)
                            setSubmitted(false)
                          }}
                          className="mt-7 rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-white/50 hover:text-white"
                        >
                          Submit Another Inquiry
                        </button>
                      </motion.div>
                    ) : (
                      <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="flex items-center justify-between pb-1">
                          <div>
                            <h3 className="type-card-h3 text-white">Request a Quote</h3>
                            <p className="mt-0.5 text-xs font-medium text-zinc-200">
                              Amidhara Borewell · Vadodara
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-emerald-400 tabular-nums backdrop-blur-sm">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            24/7
                          </span>
                        </div>

                        <div className="relative">
                          <input
                            id="name"
                            name="name"
                            type="text"
                            autoComplete="name"
                            required
                            value={form.name}
                            onChange={handleChange}
                            placeholder=" "
                            className={FLOATING_INPUT_CLASS}
                          />
                          <label htmlFor="name" className={FLOATING_LABEL_CLASS}>
                            Your Full Name *
                          </label>
                        </div>

                        <div className="relative">
                          <input
                            id="phone"
                            name="phone"
                            type="tel"
                            autoComplete="tel"
                            required
                            value={form.phone}
                            onChange={handleChange}
                            placeholder=" "
                            className={FLOATING_INPUT_CLASS}
                          />
                          <label htmlFor="phone" className={FLOATING_LABEL_CLASS}>
                            Phone Number *
                          </label>
                        </div>

                        <div className="relative">
                          <input
                            id="location"
                            name="location"
                            type="text"
                            autoComplete="address-level2"
                            value={form.location}
                            onChange={handleChange}
                            placeholder=" "
                            className={FLOATING_INPUT_CLASS}
                          />
                          <label htmlFor="location" className={FLOATING_LABEL_CLASS}>
                            Site Location / City
                          </label>
                        </div>

                        <div className="relative">
                          <select
                            id="service"
                            name="service"
                            value={form.service}
                            onChange={handleChange}
                            aria-label="Select a service"
                            className="w-full rounded-[14px] border border-zinc-700/80 bg-[#070a10]/75 p-3.5 text-[14px] font-medium text-white backdrop-blur-sm outline-none transition focus:border-sky-400 focus:bg-[#070a10]/90 focus:ring-2 focus:ring-sky-400/20 sm:p-4 sm:text-[15px]"
                          >
                            <option value="" disabled className="bg-[#0c111a]">
                              Select a service
                            </option>
                            <option value="New Borewell Drilling" className="bg-[#0c111a]">
                              New Borewell Drilling
                            </option>
                            <option
                              value="Borewell Installation & Water Testing"
                              className="bg-[#0c111a]"
                            >
                              Borewell Installation &amp; Water Testing
                            </option>
                            <option
                              value="Submersible Pump Installation & Repair"
                              className="bg-[#0c111a]"
                            >
                              Submersible Pump Installation &amp; Repair
                            </option>
                            <option
                              value="Maintenance, Flushing & Emergency"
                              className="bg-[#0c111a]"
                            >
                              Maintenance, Flushing &amp; Emergency
                            </option>
                          </select>
                        </div>

                        <div className="relative">
                          <textarea
                            id="message"
                            name="message"
                            rows={3}
                            value={form.message}
                            onChange={handleChange}
                            placeholder=" "
                            className={FLOATING_INPUT_CLASS}
                          />
                          <label htmlFor="message" className={FLOATING_LABEL_CLASS}>
                            Project Details
                          </label>
                        </div>

                        {submitError && (
                          <p
                            role="alert"
                            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300"
                          >
                            {submitError}
                          </p>
                        )}

                        <motion.button
                          type="submit"
                          disabled={submitting}
                          whileHover={submitting ? undefined : { scale: 1.01 }}
                          whileTap={submitting ? undefined : { scale: 0.99 }}
                          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3.5 text-sm font-bold tracking-wide text-white uppercase shadow-lg shadow-sky-500/20 transition hover:from-sky-400 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-60 sm:py-4"
                        >
                          <span>{submitting ? 'Sending...' : 'Send Request'}</span>
                          <Send className="h-4 w-4" />
                        </motion.button>
                      </form>
                    )}
                  </div>

                  {/* Mobile Home Indicator Bar */}
                  <div className="relative z-10 flex justify-center pb-3 pt-1">
                    <div className="h-1 w-28 rounded-full bg-zinc-700/80" />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
