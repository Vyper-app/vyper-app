import { useEffect, useState } from 'react';

export function VyperLogo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Vyper"
    >
      <rect width="32" height="32" rx="9" fill="#151A22" />
      <path
        d="M7.5 8.5L16 24.5L24.5 8.5H20.2L16 16.8L11.8 8.5H7.5Z"
        fill="#F4F6FA"
      />
      <path d="M14 8.5L16 12.6L18 8.5H14Z" fill="#3B82F6" />
    </svg>
  );
}

export function TokenAvatar({
  src,
  symbol,
  size = 32,
}: {
  src?: string | null;
  symbol: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && !src.includes('missing.png') ? src : null;

  useEffect(() => {
    setFailed(false);
  }, [validSrc]);

  if (validSrc && !failed) {
    return (
      <img
        src={validSrc}
        alt={symbol}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className="rounded-full object-cover bg-[#181E28] shrink-0"
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.33)) }}
      className="rounded-full bg-[#1C2330] text-[#D0D7E2] font-semibold flex items-center justify-center shrink-0 select-none shade-pill"
    >
      {symbol.slice(0, 3).toUpperCase()}
    </div>
  );
}

export function DexAvatar({
  dexId,
  name,
  size = 18,
}: {
  dexId: string;
  name: string;
  size?: number;
}) {
  const lower = dexId.toLowerCase();

  // Crisp monochrome SVG marks for Solana DEX venues (zero broken external icons)
  if (lower.includes('raydium')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0 rounded-full bg-[#181E28]"
        aria-label={name}
      >
        <path
          d="M12 3.5L19.4 7.8V16.2L12 20.5L4.6 16.2V7.8L12 3.5Z"
          stroke="#98A2B3"
          strokeWidth="1.6"
        />
        <path d="M9.2 15.2V8.8H13.1C14.3 8.8 15 9.5 15 10.5C15 11.4 14.3 12.1 13.1 12.1H9.2M12.4 12.1L15.1 15.2" stroke="#F4F6FA" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (lower.includes('meteora')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0 rounded-full bg-[#181E28]"
        aria-label={name}
      >
        <circle cx="12" cy="12" r="9" fill="#181E28" />
        <path
          d="M6.5 14.5L13.5 7.5M10 16.5L17 9.5M8 10L11 7"
          stroke="#F4F6FA"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="15.8" cy="8.2" r="1.5" fill="#3B82F6" />
      </svg>
    );
  }

  if (lower.includes('orca')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0 rounded-full bg-[#181E28]"
        aria-label={name}
      >
        <circle cx="12" cy="12" r="6.5" stroke="#98A2B3" strokeWidth="1.7" />
        <path
          d="M7.5 12C7.5 9.5 9.5 7.5 12 7.5C14.5 7.5 16.5 9.5 16.5 12"
          stroke="#F4F6FA"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="1.6" fill="#3B82F6" />
      </svg>
    );
  }

  if (lower.includes('pump')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0 rounded-full bg-[#181E28]"
        aria-label={name}
      >
        <rect x="6" y="8" width="12" height="8" rx="4" transform="rotate(-35 12 12)" stroke="#F4F6FA" strokeWidth="1.6" />
        <path d="M9.5 14.5L14.5 9.5" stroke="#98A2B3" strokeWidth="1.4" />
      </svg>
    );
  }

  if (lower.includes('jupiter') || lower.includes('jup')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="shrink-0 rounded-full bg-[#181E28]"
        aria-label={name}
      >
        <path d="M5.5 10.5C9.5 7.5 14.5 7.5 18.5 10.5" stroke="#F4F6FA" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M6.5 14C10 12 14 12 17.5 14" stroke="#98A2B3" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.5 17C11 16 13 16 15.5 17" stroke="#3B82F6" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <span
      style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.44)) }}
      className="rounded-full bg-[#1C2330] text-[#D0D7E2] font-mono-num font-semibold inline-flex items-center justify-center shrink-0"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export const USDC_LOGO_URL = '/logos/usdc.png';

export const SOL_LOGO_URL = '/logos/sol.jpg';
