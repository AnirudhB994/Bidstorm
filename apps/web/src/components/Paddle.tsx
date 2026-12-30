/** The visitor's own paddle. It rises when there is a name on it. */
export function Paddle({ name }: { name: string }) {
  const size = name.length <= 6 ? 'text-[8em]' : name.length <= 8 ? 'text-[6em]' : name.length <= 16 ? 'text-[4.6em]' : 'text-[3.4em]'
  return (
    // cqmax is the scale of the saleroom behind it, and every size here is in em, so both grow together
    <div
      aria-hidden="true"
      className={`w-[36em] origin-bottom text-[1.25cqmax] transition-transform duration-500 ease-paddle motion-reduce:transition-none lg:text-[1cqmax] ${
        name ? 'translate-y-0 rotate-3 starting:translate-y-1/3 starting:-rotate-6' : 'translate-y-1/3 -rotate-6'
      }`}
    >
      <div className="relative z-10 h-[32em] rounded-[10em] bg-marigold p-[1.5em] text-ink shadow-[inset_0_-0.75em_0_#dd9d0c,0_2em_4em_rgb(4_24_30/0.35)]">
        <div className="grid size-full place-items-center rounded-[8.5em] border-2 border-ink/20 px-[2em] text-center">
          <span className={`display line-clamp-3 max-w-full wrap-anywhere ${size}`}>{name}</span>
        </div>
      </div>
      <div className="mx-auto -mt-[1em] h-[40em] w-[6em] bg-[#c08a52] shadow-[inset_-1.5em_0_0_#a06f3c]" />
    </div>
  )
}
