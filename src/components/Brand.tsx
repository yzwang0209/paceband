/** 品牌标记：秒表环 + 配速带刻度 */
export function BrandMark({ className = 'brand__mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
      <circle cx="16" cy="17.5" r="10.2" stroke="currentColor" strokeWidth="1.7" opacity="0.95" />
      <circle cx="16" cy="17.5" r="10.2" stroke="currentColor" strokeWidth="5" opacity="0.06" />
      <path d="M16 4.2v3.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12.4 4.2h7.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" opacity="0.7" />
      <path d="M16 17.5v-5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M16 17.5l4.1 2.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <circle cx="16" cy="17.5" r="1.5" fill="currentColor" />
      <path
        d="M22.6 10.4l2.1-2.1"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.5"
      />
    </svg>
  )
}

export function Brand({ href }: { href: string }) {
  return (
    <a className="brand" href={href} aria-label="配速带 PaceBand 首页">
      <BrandMark />
      <span className="brand__text">
        <span className="brand__name">配速带</span>
        <span className="brand__latin">PaceBand</span>
      </span>
    </a>
  )
}
