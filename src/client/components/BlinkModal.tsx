import { useEffect, useState } from 'react';
import { Check, Copy, Lightning, ShieldCheck, X } from '@phosphor-icons/react';

interface BlinkActionMetadata {
  title: string;
  description: string;
  icon: string;
  label: string;
  disabled?: boolean;
  error?: { message: string };
  links?: {
    actions?: Array<{
      label: string;
      href: string;
    }>;
  };
}

interface BlinkModalProps {
  open: boolean;
  actionPath: string;
  onClose: () => void;
}

export function BlinkModal({ open, actionPath, onClose }: BlinkModalProps) {
  const [meta, setMeta] = useState<BlinkActionMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const fullActionUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${actionPath.startsWith('/') ? actionPath : `/${actionPath.replace(/^https?:\/\/[^/]+/, '')}`}`
      : actionPath;

  const dialUrl = `https://dial.to/?action=${encodeURIComponent(`solana-action:${fullActionUrl}`)}`;

  useEffect(() => {
    if (!open || !actionPath) return;
    setLoading(true);
    fetch(fullActionUrl)
      .then((r) => r.json())
      .then((data) => setMeta(data as BlinkActionMetadata))
      .catch(() => setMeta(null))
      .finally(() => setLoading(false));
  }, [open, fullActionUrl, actionPath]);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullActionUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl shade-modal p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lightning size={18} weight="duotone" className="text-[#3B82F6]" />
            <h3 className="text-[15px] font-semibold text-[#F4F6FA]">Guarded Solana Blink</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full shade-pill flex items-center justify-center text-[#98A2B3] hover:text-[#F4F6FA] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Blink Card Preview */}
        <div className="rounded-2xl shade-elevated p-4 space-y-3">
          {loading ? (
            <div className="py-8 text-center text-[12px] text-[#636E80]">
              Verifying live action endpoint
            </div>
          ) : meta ? (
            <>
              <div className="flex items-center gap-3">
                <img
                  src={meta.icon}
                  alt={meta.title}
                  className="w-11 h-11 rounded-2xl object-cover bg-[#0C0F14]"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F4F6FA] truncate">
                    {meta.title}
                  </div>
                  <div className="text-[11px] text-[#98A2B3] line-clamp-2">
                    {meta.description}
                  </div>
                </div>
              </div>

              {meta.disabled && meta.error ? (
                <div className="px-3 py-2 rounded-xl status-pill-danger text-[11px] font-medium">
                  {meta.error.message}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl status-pill-pass text-[11px] font-medium flex items-center gap-1.5">
                  <ShieldCheck size={14} weight="duotone" />
                  <span>Verified at signing time before transaction build</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                {(meta.links?.actions ?? []).slice(0, 3).map((act) => (
                  <div
                    key={act.label}
                    className={`h-9 rounded-xl flex items-center justify-center text-[12px] font-semibold ${
                      meta.disabled
                        ? 'bg-[#1A202B] text-[#636E80]'
                        : 'shade-btn-blue text-white'
                    }`}
                  >
                    {act.label}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-[12px] text-[#98A2B3]">Unable to load action preview</div>
          )}
        </div>

        {/* Share Controls */}
        <div className="space-y-2">
          <div className="rounded-xl shade-well px-3 py-2 text-[11px] font-mono-num text-[#98A2B3] truncate">
            {fullActionUrl}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="h-10 rounded-xl shade-pill text-[12px] font-semibold text-[#F4F6FA] flex items-center justify-center gap-1.5 hover:bg-[#1E2532] cursor-pointer"
            >
              {copied ? <Check size={14} className="text-[#22C55E]" /> : <Copy size={14} />}
              <span>{copied ? 'Copied URL' : 'Copy Blink'}</span>
            </button>
            <a
              href={dialUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 rounded-xl shade-btn-blue text-[12px] font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <span>Open in Dial</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
