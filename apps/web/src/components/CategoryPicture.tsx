import type { Category } from '@bidstorm/shared/types'
import type { ReactNode } from 'react'

const items: Record<Category, ReactNode> = {
  phones: (
    <g transform="rotate(-8 200 140)">
      <rect x="152" y="46" width="96" height="190" rx="16" fill="#06232b" />
      <rect x="159" y="53" width="82" height="176" rx="10" fill="#a9c3c7" />
      <path d="M159 176 L190 142 L214 168 L241 146 V219 a10 10 0 0 1 -10 10 H169 a10 10 0 0 1 -10 -10 Z" fill="#d2674a" />
      <circle cx="216" cy="96" r="13" fill="#fbe6c6" />
      <rect x="184" y="60" width="32" height="7" rx="3.5" fill="#06232b" />
    </g>
  ),
  art: (
    <g transform="translate(0 14)">
      <rect x="94" y="52" width="212" height="166" fill="#8a5a1f" />
      <rect x="94" y="52" width="212" height="159" fill="#c9933d" />
      <rect x="108" y="66" width="184" height="131" fill="#f3b78f" />
      <circle cx="240" cy="108" r="18" fill="#fbe6c6" />
      <path d="M108 146 L152 102 L186 134 L220 112 L292 156 V197 H108 Z" fill="#d2674a" />
      <path d="M108 168 L146 150 L202 172 L248 154 L292 174 V197 H108 Z" fill="#8c3340" />
    </g>
  ),
  books: (
    <g>
      <rect x="112" y="204" width="176" height="32" rx="4" fill="#8c3340" />
      <rect x="124" y="209" width="164" height="22" fill="#fbe6c6" />
      <rect x="126" y="172" width="156" height="32" rx="4" fill="#c9933d" />
      <rect x="126" y="177" width="144" height="22" fill="#fbe6c6" />
      <g transform="rotate(-6 200 120)">
        <rect x="150" y="56" width="98" height="116" rx="4" fill="#d9e4e4" />
        <rect x="144" y="52" width="98" height="116" rx="4" fill="#d2674a" />
        <rect x="144" y="52" width="12" height="116" fill="#8c3340" />
        <rect x="172" y="76" width="54" height="8" rx="4" fill="#fbe6c6" />
        <rect x="172" y="92" width="36" height="8" rx="4" fill="#fbe6c6" />
      </g>
    </g>
  ),
  other: (
    <g>
      <path d="M176 70 H224 L216 92 Q256 118 250 170 Q246 214 222 236 H178 Q154 214 150 170 Q144 118 184 92 Z" fill="#d2674a" />
      <path d="M151 152 Q200 172 249 152 L250 176 Q200 196 150 176 Z" fill="#fbe6c6" />
      <rect x="170" y="62" width="60" height="12" rx="6" fill="#8c3340" />
    </g>
  ),
}

/** The standard picture for a category: the item on show in the saleroom. */
export function CategoryPicture({ category }: { category: Category }) {
  return (
    <svg viewBox="0 0 400 300" aria-hidden="true" className="block w-full">
      <rect width="400" height="300" fill="#0f4c5c" />
      <path d="M170 0 H230 L330 262 H70 Z" fill="#1b6475" />
      <rect y="250" width="400" height="50" fill="#0c4250" />
      <rect x="84" y="236" width="232" height="64" fill="#8a5a1f" />
      <rect x="76" y="232" width="248" height="12" rx="3" fill="#c9933d" />
      {items[category]}
    </svg>
  )
}
