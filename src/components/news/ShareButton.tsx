'use client';
import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';

export function ShareButton({ title, text }: { title: string; text?: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); } catch {}
      return;
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };
  return (
    <button onClick={share} className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold text-brand">
      {copied ? <Check size={16} /> : <Share2 size={16} />} {copied ? 'Bağlantı kopyalandı' : 'Paylaş'}
    </button>
  );
}
