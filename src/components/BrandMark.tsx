export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-semibold tracking-tight whitespace-nowrap shrink-0 select-none ${
        light ? 'text-white' : 'text-[#0F172A] dark:text-white'
      }`}
      style={{ fontFamily: 'var(--font-display)' }}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="5"
          className={light ? 'fill-[#3B82F6]' : 'fill-[#2563EB]'}
        />
        <path
          d="M7.5 14.5C9.5 11 11.5 11 12.5 13C13.5 15 15 13 16.5 9.5"
          stroke="white"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[18px] leading-none tracking-[-0.03em]">WAVEit</span>
    </span>
  );
}
